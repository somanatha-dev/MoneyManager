// The report as an Excel file. Amounts are numbers and days are dates, so that somebody can go on working with them.
// Every text is written as text. A note that begins with "=" stays a note and never becomes a formula.
const { plain } = require('../../../Frontend/src/domain/evidence.js')

const navy = '#04285C'
const soft = '#EFF4F9'
const muted = '#51617A'
const line = '#D5DFEA'

/** Rupees the way India groups them. Excel can only do that with a rule for lakhs and one for crores. */
const groups = (sign, more) =>
  `[${more}10000000]${sign}##\\,##\\,##\\,##0.00;[${more}100000]${sign}##\\,##\\,##0.00;${sign}#,##0.00`
const inRupees = groups('"₹"', '>=')
const below = groups('"-₹"', '<=-')

/** Excel takes 32,767 letters in one cell, and none of the invisible ones. */
// eslint-disable-next-line no-control-regex
const clean = (text) =>
  String(text)
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
    .slice(0, 32000)
const words = (value, more = {}) =>
  value === '' || value == null ? null : { value: clean(value), type: String, format: '@', ...more }
const amount = (paise, more = {}) =>
  paise == null
    ? null
    : { value: paise / 100, type: Number, format: paise < 0 ? below : inRupees, align: 'right', ...more }
const count = (value) => (value == null ? null : { value, type: Number, format: '#,##0', align: 'right' })
const percent = (value) =>
  value == null ? null : { value: value / 100, type: Number, format: '0%', align: 'right' }
/** Noon, so that no time zone can turn it into the day before. */
const day = (date) =>
  date ? { value: new Date(date + 'T12:00:00Z'), type: Date, format: 'dd mmm yyyy', align: 'left' } : null
const month = (value) => ({
  value: new Date(value + '-01T12:00:00Z'),
  type: Date,
  format: 'mmmm yyyy',
  align: 'left',
})

const head = (names, right = []) =>
  names.map((name) => ({
    ...{
      value: name,
      type: String,
      fontWeight: 'bold',
      textColor: '#FFFFFF',
      backgroundColor: navy,
      height: 22,
    },
    ...{ alignVertical: 'center', align: right.includes(name) ? 'right' : 'left' },
  }))
const strong = (cells) =>
  cells.map((cell) => ({
    ...(cell ?? { value: '', type: String }),
    ...{ fontWeight: 'bold', topBorderStyle: 'thin', topBorderColor: line, backgroundColor: soft },
  }))
const sum = (list, name) => list.reduce((all, item) => all + (item[name] ?? 0), 0)

/** A sheet with one table. `columns` are `[name, width, cell, isNumber]`. */
function table(sheet, columns, list, { total, landscape = false, empty } = {}) {
  const names = columns.map(([name]) => name)
  const right = columns.filter(([, , , isNumber]) => isNumber).map(([name]) => name)
  const rows = list.map((item) => columns.map(([, , cell]) => cell(item)))
  const last = !list.length && empty ? [[words(empty, { textColor: muted })]] : total ? [strong(total)] : []
  return {
    sheet,
    data: [head(names, right), ...rows, ...last],
    columns: columns.map(([, width]) => ({ width })),
    stickyRowsCount: 1,
    orientation: landscape ? 'landscape' : 'portrait',
    ...(list.length > 1
      ? { autoFilter: { from: { row: 1, column: 1 }, to: { row: list.length + 1, column: columns.length } } }
      : {}),
  }
}

function summarySheet(report, text) {
  const { key, before, priorities } = report
  const wide = (value, more) => [
    words(value, { columnSpan: 3, wrap: true, alignVertical: 'top', ...more }),
    null,
    null,
  ]
  const title = (value) => [[], wide(value, { fontWeight: 'bold', fontSize: 14, textColor: navy })]
  /** Longer than one line, so the row has to be higher. Excel does not do that by itself for cells that belong together. */
  const sentence = (parts) => {
    const value = plain(parts)
    return wide(value, { height: 16 * Math.ceil(value.length / 78) + 2 })
  }
  const compared = (name, now, then) => [words(name), amount(now), before ? amount(then) : null]
  return {
    sheet: 'Summary',
    columns: [{ width: 34 }, { width: 22 }, { width: 24 }],
    showGridLines: false,
    data: [
      wide('MoneyManager', { textColor: muted }),
      wide(report.title, { fontWeight: 'bold', fontSize: 20, textColor: navy, height: 30 }),
      wide(`${report.name}. ${report.days ? report.days + '. ' : ''}Made on ${report.made}.`, {
        textColor: muted,
      }),
      ...(report.late ? [wide(`The records begin on ${report.late}.`, { textColor: muted })] : []),
      ...title('What stands out'),
      ...[...text.opening, ...text.findings].map(sentence),
      ...(text.ideas.length ? [...title('Ideas'), ...text.ideas.map(sentence)] : []),
      ...(text.by === 'ai'
        ? [
            wide('Written by AI from the totals. Every figure was worked out by MoneyManager.', {
              textColor: muted,
              fontStyle: 'italic',
            }),
          ]
        : []),
      [],
      head(['Key figures', 'This time', before ? 'The time before' : ''], ['This time', 'The time before']),
      compared('Earned', key.earned, before?.earned),
      compared('Spent', key.spent, before?.spent),
      compared('of that bills', key.bills, before?.bills),
      compared('of that everyday', key.everyday, before?.everyday),
      strong(compared('Kept', key.kept, before?.kept)),
      [words('Kept, of what was earned'), percent(key.keptShare), null],
      [words('Moved to investments'), amount(key.invested), null],
      [words('Borrowed'), amount(key.borrowed), null],
      [words('Paid back'), amount(key.repaid), null],
      [words('Cash on the last day'), amount(key.cash), null],
      [words('Still owed on the last day'), amount(key.debt), null],
      ...(before ? [wide(`The time before is ${before.name}.`, { textColor: muted })] : []),
      [],
      head(['How necessary it was', 'Spent', 'Share'], ['Spent', 'Share']),
      ...priorities.map((item) => [words(item.name), amount(item.amount), percent(item.share)]),
    ],
  }
}

function sheets(report, text) {
  const { months, categories, bills, loans, goals, entries, before } = report
  const incoming = entries.filter((row) => row.incoming)
  const outgoing = entries.filter((row) => !row.incoming)
  return [
    summarySheet(report, text),
    table(
      'Months',
      [
        ['Month', 20, (x) => month(x.month)],
        ['Earned', 17, (x) => amount(x.earned), true],
        ['Spent', 17, (x) => amount(x.spent), true],
        ['Kept', 17, (x) => amount(x.kept), true],
        ['Bills', 17, (x) => amount(x.bills), true],
        ['Everyday', 17, (x) => amount(x.everyday), true],
        ['Invested', 17, (x) => amount(x.invested), true],
        ['Entries', 10, (x) => count(x.count), true],
      ],
      months,
      {
        landscape: true,
        total: [
          words('Total'),
          ...['earned', 'spent', 'kept', 'bills', 'everyday', 'invested'].map((name) =>
            amount(sum(months, name))
          ),
          count(sum(months, 'count')),
        ],
      }
    ),
    table(
      'Categories',
      [
        ['Category', 28, (x) => words(x.name)],
        ['Spent', 17, (x) => amount(x.amount), true],
        ['Share', 10, (x) => percent(x.share), true],
        ['Entries', 10, (x) => count(x.count), true],
        ...(before
          ? [
              ['Time before', 17, (x) => amount(x.before), true],
              ['Change', 17, (x) => amount(x.change), true],
            ]
          : []),
      ],
      categories,
      {
        empty: 'Nothing was spent.',
        total: [
          words('Total'),
          amount(sum(categories, 'amount')),
          null,
          count(sum(categories, 'count')),
          ...(before ? [amount(sum(categories, 'before')), amount(sum(categories, 'change'))] : []),
        ],
      }
    ),
    table(
      'Bills',
      [
        ['Bill', 28, (x) => words(x.name)],
        ['How often', 18, (x) => words(x.often)],
        ['Amount', 17, (x) => amount(x.amount), true],
        ['Amount changes', 16, (x) => words(x.varies ? 'Yes' : 'No')],
        ['Paid in this time', 18, (x) => amount(x.paid), true],
        ['Payments', 11, (x) => count(x.times), true],
        ['Next due', 14, (x) => day(x.due)],
        ['State', 11, (x) => words(x.status)],
      ],
      bills,
      { landscape: true, empty: 'There are no bills.' }
    ),
    table(
      'Loans',
      [
        ['Borrowed from', 28, (x) => words(x.from)],
        ['On', 14, (x) => day(x.date)],
        ['Amount', 17, (x) => amount(x.amount), true],
        ['Paid back', 17, (x) => amount(x.repaid), true],
        ['Still owed', 17, (x) => amount(x.left), true],
        ['Due', 14, (x) => day(x.due)],
      ],
      loans,
      { landscape: true, empty: 'Nothing was borrowed.' }
    ),
    table(
      'Goals',
      [
        ['Goal', 28, (x) => words(x.name)],
        ['Needed', 17, (x) => amount(x.target), true],
        ['Put aside', 17, (x) => amount(x.saved), true],
        ['Reached', 10, (x) => percent(x.share), true],
        ['Each month', 17, (x) => amount(x.monthly || null), true],
        ['Done in', 18, (x) => (x.finish ? month(x.finish) : words(x.reached ? 'Reached' : ''))],
      ],
      goals,
      { landscape: true, empty: 'There are no savings goals.' }
    ),
    table(
      'Entries',
      [
        ['Date', 14, (x) => day(x.date)],
        ['Time', 8, (x) => words(x.time)],
        ['Kind', 20, (x) => words(x.type)],
        ['Category', 22, (x) => words(x.category)],
        ['Note', 44, (x) => words(x.note)],
        ['Necessary?', 14, (x) => words(x.priority)],
        ['Bill', 7, (x) => words(x.bill ? 'Yes' : '')],
        ['Money in', 17, (x) => (x.incoming ? amount(x.amount) : null), true],
        ['Money out', 17, (x) => (x.incoming ? null : amount(x.amount)), true],
      ],
      entries,
      {
        landscape: true,
        empty: 'Nothing is recorded for this time.',
        total: [
          words('Total'),
          ...[null, null, null, null, null, null],
          amount(sum(incoming, 'amount')),
          amount(sum(outgoing, 'amount')),
        ],
      }
    ),
  ]
}

/** The whole file, in memory. It is never written to a disk. */
async function makeExcel(report, text) {
  const { default: write } = require('write-excel-file/node')
  return write(sheets(report, text), { fontFamily: 'Calibri', fontSize: 11 }).toBuffer()
}

module.exports = { makeExcel }
