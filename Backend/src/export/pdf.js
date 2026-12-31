// The report as a PDF, in the colours of the app and for paper: always light, on A4. It is drawn in one go from the top
// of the first page to the end, and whatever does not fit goes on on the next page.
const PDFDocument = require('pdfkit')
const { plain } = require('../../../Frontend/src/domain/evidence.js')
const { label, money } = require('../../../Frontend/src/domain/model.js')
const { createWriter } = require('./pdfText')
const { fullDay } = require('./report')

const colors = {
  navy: '#04285c',
  ink: '#081730',
  muted: '#51617a',
  line: '#d5dfea',
  soft: '#f0f4f9',
  onNavy: '#ffffff',
  softOnNavy: '#cfe3f8',
  mark: '#8fd0ff',
  accent: '#0b5fb3',
  // Two colours that also differ for people who mix up red and green.
  spent: '#0b5fb3',
  earned: '#1f9d7a',
  // From dark to light: necessary, moderate, unnecessary.
  levels: ['#04285c', '#4d97de', '#b9d7f3'],
}
const page = { width: 595.28, height: 841.89, side: 42, top: 46, bottom: 52 }
const inner = page.width - 2 * page.side
/** More rows than anybody reads on paper. The Excel file has all of them. */
const mostEntries = 2000

/** ₹12,34,567 on an axis would take more room than the bars. */
function short(paise) {
  const rupees = paise / 100
  const [value, unit] =
    rupees >= 1e7
      ? [rupees / 1e7, ' Cr']
      : rupees >= 1e5
        ? [rupees / 1e5, ' L']
        : rupees >= 1e4
          ? [rupees / 1000, 'K']
          : [rupees, '']
  return '₹' + (Number.isInteger(value) ? value.toLocaleString('en-IN') : value.toFixed(1)) + unit
}
/** The next round number above, so that the axis has clean steps. */
function roundUp(value) {
  const size = 10 ** Math.floor(Math.log10(value))
  return [1, 2, 2.5, 4, 5, 10].map((step) => step * size).find((step) => step >= value)
}

function draw(doc, report, text, { withEntries }) {
  const writer = createWriter(doc)
  const { write, layout, put, heightOf } = writer
  let y = 0

  function newPage() {
    doc.addPage()
    y = page.top
  }
  /** Goes on to a new page if less than this is left. */
  function need(height) {
    if (y + height > page.height - page.bottom) newPage()
  }
  const box = (x, top, width, height, color, radius = 10) =>
    doc.roundedRect(x, top, width, height, radius).fill(color)
  const rule = (top, from = page.side, to = page.width - page.side) =>
    doc.moveTo(from, top).lineTo(to, top).lineWidth(0.6).strokeColor(colors.line).stroke()
  /** The title stays with at least the beginning of what it is about. */
  function heading(title, more = '', follows = 90) {
    need(44 + follows)
    if (y > page.top) y += 22
    y = write(title, page.side, y, { font: 'title', size: 15, color: colors.navy, width: inner })
    if (more) y = write(more, page.side, y + 1, { size: 9, color: colors.muted, width: inner, most: 2 })
    y += 8
  }

  // ---- The first page

  function cover() {
    doc.addPage()
    const height = 158
    const fill = doc.linearGradient(0, 0, page.width, height)
    fill.stop(0, '#011647').stop(0.55, '#06346f').stop(1, '#0c56a0')
    doc.rect(0, 0, page.width, height).fill(fill)
    doc.save().translate(page.side, 34).scale(0.86)
    doc.path('M3 20 9 6Q10 4 11 6L17 18 22 6Q23 4 24 6L31 20')
    doc.lineWidth(5.4).lineCap('round').lineJoin('round').strokeColor(colors.mark).stroke().restore()
    write('MoneyManager', page.side + 38, 38, {
      font: 'strong',
      size: 11.5,
      color: colors.onNavy,
      width: 200,
    })
    write('Made on ' + report.made, page.side, 38, {
      ...{ size: 9, color: colors.softOnNavy, width: inner, align: 'right' },
    })
    let at = write(report.title, page.side, 78, {
      font: 'title',
      size: 25,
      color: colors.onNavy,
      width: inner,
    })
    const about = [report.name, report.days].filter(Boolean).join('  ·  ')
    at = write(about, page.side, at + 2, { size: 11, color: colors.softOnNavy, width: inner })
    y = height + 18
    if (report.late)
      y =
        write(`The records begin on ${report.late}.`, page.side, y, {
          size: 9,
          color: colors.muted,
          width: inner,
        }) + 8
  }

  function tiles() {
    const { key, before } = report
    const gap = (now, then) => {
      if (!before) return ''
      const by = now - then
      return by ? `${money(Math.abs(by))} ${by > 0 ? 'more' : 'less'} than before` : 'The same as before'
    }
    const list = [
      ['Earned', key.earned, gap(key.earned, before?.earned)],
      ['Spent', key.spent, gap(key.spent, before?.spent)],
      [
        'Kept',
        key.kept,
        key.keptShare == null ? 'More was spent than came in' : key.keptShare + '% of what was earned',
      ],
      ['Bills', key.bills, gap(key.bills, before?.bills)],
      ['Cash', key.cash, 'On the last day'],
      ['Still owed', key.debt, key.debt ? 'On the last day' : 'No open loan'],
    ]
    const [space, height] = [9, 66]
    const width = (inner - 2 * space) / 3
    list.forEach(([name, amount, note], i) => {
      const x = page.side + (i % 3) * (width + space)
      const top = y + Math.floor(i / 3) * (height + space)
      box(x, top, width, height, colors.soft)
      write(name, x + 12, top + 9, { size: 9, color: colors.muted, width: width - 24 })
      write(money(amount), x + 12, top + 22, {
        font: 'title',
        size: 16,
        color: colors.ink,
        width: width - 20,
      })
      write(note, x + 12, top + 46, { size: 8, color: colors.muted, width: width - 18 })
    })
    y += 2 * height + space
    if (before)
      y = write(`Before means ${before.name}.`, page.side, y + 6, {
        size: 8,
        color: colors.muted,
        width: inner,
      })
  }

  function sentences() {
    heading('What stands out', '', 60)
    for (const parts of text.opening)
      y = write(plain(parts), page.side, y, { size: 11, color: colors.ink, width: inner, most: 8 }) + 4
    const points = (list) => {
      for (const parts of list) {
        const lines = layout(plain(parts), { size: 10, width: inner - 16, most: 8 })
        need(lines.length * heightOf(10) + 4)
        doc.circle(page.side + 4, y + 7.4, 1.9).fill(colors.accent)
        y = put(lines, page.side + 16, y, { size: 10, color: colors.ink }) + 3
      }
    }
    y += 2
    points(text.findings)
    if (text.ideas.length) {
      need(60)
      y =
        write('Ideas', page.side, y + 8, { font: 'strong', size: 10.5, color: colors.navy, width: inner }) + 3
      points(text.ideas)
    }
    if (text.by === 'ai')
      y = write(
        'Written by AI from the totals. Every figure was worked out by MoneyManager.',
        page.side,
        y + 5,
        {
          ...{ size: 8.5, color: colors.muted, width: inner },
        }
      )
  }

  // ---- Tables

  /** `columns` are `{ name, width, get, right, most, strong }`. Widths are shares of the page. */
  function table(columns, rows, { total, size = 9 } = {}) {
    const all = columns.reduce((sum, column) => sum + column.width, 0)
    const space = 10
    let x = page.side
    const placed = columns.map((column) => {
      const width = (column.width / all) * inner
      const place = { ...column, x: x + (column === columns[0] ? 0 : space / 2), width: width - space / 2 }
      x += width
      return place
    })
    const row = (cells, how) => {
      const laid = placed.map((column, i) =>
        layout(cells[i], {
          size,
          width: column.width - 2,
          most: column.most ?? 1,
          font: how.font ?? (column.strong ? 'strong' : 'text'),
        })
      )
      const height = Math.max(...laid.map((lines) => lines.length)) * heightOf(size) + 7
      return { laid, height, how }
    }
    const paint = ({ laid, height, how }) => {
      placed.forEach((column, i) =>
        put(laid[i], column.x, y + 3.5, {
          ...{
            size,
            color: how.color ?? colors.ink,
            width: column.width - 2,
            align: column.right ? 'right' : 'left',
          },
          font: how.font ?? (column.strong ? 'strong' : 'text'),
        })
      )
      y += height
      rule(y)
    }
    const names = row(
      columns.map(({ name }) => name),
      { font: 'strong', color: colors.muted }
    )
    need(names.height + 40)
    paint(names)
    for (const item of rows) {
      const next = row(
        columns.map(({ get }) => get(item)),
        {}
      )
      if (y + next.height > page.height - page.bottom) {
        newPage()
        paint(names)
      }
      paint(next)
    }
    if (total) {
      const last = row(total, { font: 'strong' })
      need(last.height)
      paint(last)
    }
  }
  const rupees = (value) => (value == null ? '' : money(value))
  const sum = (list, name) => list.reduce((amount, item) => amount + (item[name] ?? 0), 0)

  // ---- The parts of the report

  /** Up to two years by month, and longer than that by year. */
  function columnsOf({ months }) {
    if (months.length <= 24)
      return months.map((x) => ({
        ...x,
        mark: label(x.month, { month: 'short' }),
        year: x.month.slice(0, 4),
      }))
    const years = new Map()
    for (const { month, earned, spent } of months) {
      const year = month.slice(0, 4)
      const old = years.get(year) ?? { earned: 0, spent: 0, mark: year, year: '' }
      years.set(year, { ...old, earned: old.earned + earned, spent: old.spent + spent })
    }
    return [...years.values()]
  }
  function chart() {
    const list = columnsOf(report)
    const most = Math.max(...list.flatMap((x) => [x.earned, x.spent]))
    if (list.length < 2 || !most) return
    const [height, left] = [128, 44]
    need(height + 58)
    // What each colour means, before anybody needs it.
    let x = page.side + left
    for (const [name, color] of [
      ['Earned', colors.earned],
      ['Spent', colors.spent],
    ]) {
      doc.roundedRect(x, y + 3, 9, 9, 2.5).fill(color)
      write(name, x + 14, y, { size: 9, color: colors.muted, width: 60 })
      x += 66
    }
    y += 24
    const top = roundUp(most)
    const base = y + height
    for (let i = 0; i <= 4; i++) {
      const at = base - (height * i) / 4
      rule(at, page.side + left, page.width - page.side)
      write(short((top * i) / 4), page.side, at - 6.5, {
        size: 8,
        color: colors.muted,
        width: left - 8,
        align: 'right',
      })
    }
    const slot = (inner - left) / list.length
    const bar = Math.min(18, (slot - 6) / 2 - 1)
    const column = (value, at, color) => {
      const tall = (height * value) / top
      if (tall < 0.4) return
      const round = Math.min(4, bar / 2, tall)
      // Round at the end of the data, and square where it stands on the line.
      doc
        .moveTo(at, base)
        .lineTo(at, base - tall + round)
        .quadraticCurveTo(at, base - tall, at + round, base - tall)
        .lineTo(at + bar - round, base - tall)
        .quadraticCurveTo(at + bar, base - tall, at + bar, base - tall + round)
        .lineTo(at + bar, base)
        .fill(color)
    }
    list.forEach((item, i) => {
      const middle = page.side + left + slot * (i + 0.5)
      column(item.earned, middle - bar - 1, colors.earned)
      column(item.spent, middle + 1, colors.spent)
      const how = { size: list.length > 14 ? 7 : 8, color: colors.muted, width: slot + 8, align: 'center' }
      write(item.mark, middle - slot / 2 - 4, base + 5, how)
      if (item.year && (!i || list[i - 1].year !== item.year))
        write(item.year, middle - slot / 2 - 4, base + 16, how)
    })
    y = base + 32
  }
  function months() {
    const { months: list } = report
    if (list.length < 2) return
    heading('Month by month', '', 188)
    chart()
    table(
      [
        { name: 'Month', width: 22, get: (x) => x.name },
        { name: 'Earned', width: 17, right: true, get: (x) => rupees(x.earned) },
        { name: 'Spent', width: 17, right: true, get: (x) => rupees(x.spent) },
        { name: 'Kept', width: 17, right: true, get: (x) => rupees(x.kept) },
        { name: 'Bills', width: 17, right: true, get: (x) => rupees(x.bills) },
        { name: 'Everyday', width: 17, right: true, get: (x) => rupees(x.everyday) },
      ],
      list,
      {
        total: [
          'Total',
          ...['earned', 'spent', 'kept', 'bills', 'everyday'].map((name) => rupees(sum(list, name))),
        ],
      }
    )
  }

  function categories() {
    const { categories: list, before, priorities, key } = report
    if (!list.length) return
    heading('Where the money went', '', 130)
    // How necessary it was, as one bar with its parts.
    const parts = priorities
      .map((item, i) => ({ ...item, color: colors.levels[i] }))
      .filter((item) => item.amount)
    let x = page.side
    const wide = inner - 2 * (parts.length - 1)
    for (const { amount, color } of parts) {
      const width = Math.max(3, (wide * amount) / key.spent)
      doc.roundedRect(x, y, width, 14, Math.min(4, width / 2)).fill(color)
      x += width + 2
    }
    y += 21
    parts.forEach(({ name, share, amount, color }, i) => {
      const at = page.side + (i * inner) / 3
      doc.roundedRect(at, y + 3, 9, 9, 2.5).fill(color)
      write(`${name}: ${money(amount)}, ${share}%`, at + 14, y, {
        size: 9,
        color: colors.ink,
        width: inner / 3 - 18,
      })
    })
    y += 24
    const signed = (value) => (value == null ? '' : (value > 0 ? '+' : '') + money(value))
    table(
      [
        { name: 'Category', width: 30, get: (x) => x.name, most: 2 },
        { name: 'Entries', width: 11, right: true, get: (x) => String(x.count) },
        { name: 'Spent', width: 18, right: true, get: (x) => rupees(x.amount) },
        { name: 'Share', width: 10, right: true, get: (x) => x.share + '%' },
        ...(before
          ? [
              { name: 'Before', width: 18, right: true, get: (x) => rupees(x.before) },
              { name: 'Change', width: 18, right: true, get: (x) => signed(x.change) },
            ]
          : []),
      ],
      list,
      {
        total: [
          ...['Total', String(sum(list, 'count')), rupees(sum(list, 'amount')), ''],
          ...(before ? [rupees(sum(list, 'before')), signed(sum(list, 'change'))] : []),
        ],
      }
    )
  }

  function plans() {
    const { bills, loans, goals } = report
    if (bills.length) {
      heading('Bills')
      table(
        [
          { name: 'Bill', width: 27, get: (x) => x.name, most: 2 },
          { name: 'How often', width: 18, get: (x) => x.often },
          {
            name: 'Amount',
            width: 17,
            right: true,
            get: (x) => (x.varies && x.amount ? 'about ' : '') + rupees(x.amount),
          },
          { name: 'Paid in this time', width: 19, right: true, get: (x) => rupees(x.paid) },
          {
            name: 'Next due',
            width: 17,
            right: true,
            get: (x) => (x.active ? (x.due ? fullDay(x.due) : '') : x.status),
          },
        ],
        bills,
        { total: ['Total', '', '', rupees(sum(bills, 'paid')), ''] }
      )
    }
    if (loans.length) {
      heading('Borrowed money')
      table(
        [
          { name: 'From', width: 27, get: (x) => x.from, most: 2 },
          { name: 'On', width: 16, get: (x) => fullDay(x.date) },
          { name: 'Amount', width: 17, right: true, get: (x) => rupees(x.amount) },
          { name: 'Paid back', width: 17, right: true, get: (x) => rupees(x.repaid) },
          { name: 'Still owed', width: 17, right: true, get: (x) => rupees(x.left) },
          { name: 'Due', width: 16, right: true, get: (x) => (x.due ? fullDay(x.due) : '') },
        ],
        loans,
        { total: ['Total', '', ...['amount', 'repaid', 'left'].map((name) => rupees(sum(loans, name))), ''] }
      )
    }
    if (goals.length) {
      heading('Savings goals', 'As they are on the day this report was made.')
      table(
        [
          { name: 'Goal', width: 28, get: (x) => x.name, most: 2 },
          { name: 'Needed', width: 18, right: true, get: (x) => rupees(x.target) },
          { name: 'Put aside', width: 18, right: true, get: (x) => `${rupees(x.saved)}` },
          { name: 'Reached', width: 11, right: true, get: (x) => x.share + '%' },
          { name: 'Each month', width: 16, right: true, get: (x) => rupees(x.monthly || null) },
          {
            name: 'Done in',
            width: 16,
            right: true,
            get: (x) =>
              x.reached ? 'Reached' : x.finish ? label(x.finish, { month: 'short', year: 'numeric' }) : '',
          },
        ],
        goals
      )
    }
  }

  function entries() {
    const { entries: list } = report
    if (!withEntries || !list.length) return
    newPage()
    const shown = list.slice(-mostEntries)
    const more =
      shown.length < list.length
        ? `The last ${mostEntries.toLocaleString('en-IN')} of ${list.length.toLocaleString('en-IN')}. The Excel file has all of them.`
        : ''
    heading('Every entry', more)
    table(
      [
        { name: 'Date', width: 13, get: (x) => fullDay(x.date) },
        { name: 'What', width: 18, get: (x) => x.category || x.type },
        { name: 'Note', width: 37, get: (x) => x.note, most: 2 },
        { name: 'Money in', width: 15, right: true, get: (x) => (x.incoming ? rupees(x.amount) : '') },
        { name: 'Money out', width: 15, right: true, get: (x) => (x.incoming ? '' : rupees(x.amount)) },
      ],
      shown,
      {
        size: 8.5,
        total: [
          ...['Total', '', ''],
          ...[true, false].map((incoming) =>
            rupees(
              sum(
                shown.filter((x) => x.incoming === incoming),
                'amount'
              )
            )
          ),
        ],
      }
    )
    if (writer.state.missing) {
      need(30)
      y = write('Some letters cannot be printed here. The Excel file has them.', page.side, y + 8, {
        ...{ size: 8.5, color: colors.muted, width: inner },
      })
    }
  }

  /** At the end, because only then it is known how many pages there are. */
  function footers() {
    const { count } = doc.bufferedPageRange()
    for (let i = 0; i < count; i++) {
      doc.switchToPage(i)
      const at = page.height - 34
      const how = { size: 8, color: colors.muted, width: inner }
      write(`MoneyManager  ·  ${report.title}`, page.side, at, { ...how, width: inner - 90 })
      write(`Page ${i + 1} of ${count}`, page.side, at, { ...how, align: 'right' })
    }
  }

  cover()
  tiles()
  sentences()
  months()
  categories()
  plans()
  entries()
  footers()
}

/** The whole file, in memory. It is never written to a disk. */
function makePdf(report, text, { entries: withEntries = false } = {}) {
  const doc = new PDFDocument({
    ...{ size: 'A4', margin: 0, autoFirstPage: false, bufferPages: true, lang: 'en-IN' },
    info: { Title: `MoneyManager, ${report.title}`, Author: report.name, Creator: 'MoneyManager' },
  })
  const parts = []
  return new Promise((resolve, reject) => {
    doc.on('data', (part) => parts.push(part))
    doc.on('end', () => resolve(Buffer.concat(parts)))
    doc.on('error', reject)
    draw(doc, report, text, { withEntries })
    doc.end()
  })
}

module.exports = { makePdf, mostEntries }
