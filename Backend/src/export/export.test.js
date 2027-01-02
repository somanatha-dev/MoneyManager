// Reports as files: the figures are those of the app, both files say the same, two a week, and nothing private leaves.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { inflateRawSync } = require('node:zlib')
const { startTest, createClient } = require('../db/testStore')
const { eraseAccount } = require('../db/cleaner')
const { createQueue } = require('../controllers/exports')
const limit = require('./limit')
const { makeExcel } = require('./excel')
const { makePdf } = require('./pdf')
const { makeReport, titleOf } = require('./report')
const { byRules, wordsFor } = require('./words')
const { terms } = require('../assistant/settings')
const { plain } = require('../../../Frontend/src/domain/evidence.js')
const { advance, dayOf, fresh, summary } = require('../../../Frontend/src/domain/model.js')
const { migrateLedger } = require('../../../Frontend/src/domain/storage.js')
const { demoBills, sample } = require('../../../Frontend/tests/fixtures/ledger.js')

const today = '2026-12-27'
const now = today + 'T21:30:00.000Z'
const formula = '=HYPERLINK("http://evil.test","click")'

/** The files inside an Excel file, by name. It is a zip whose list of contents is at its end. */
function unzip(buffer) {
  const files = {}
  let at = buffer.readUInt32LE(buffer.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1')) + 16)
  while (buffer.readUInt32LE(at) === 0x02014b50) {
    const [method, size] = [buffer.readUInt16LE(at + 10), buffer.readUInt32LE(at + 20)]
    const [name, extra, comment] = [28, 30, 32].map((place) => buffer.readUInt16LE(at + place))
    const start = buffer.readUInt32LE(at + 42)
    const from = start + 30 + buffer.readUInt16LE(start + 26) + buffer.readUInt16LE(start + 28)
    const content = buffer.subarray(from, from + size)
    files[buffer.toString('utf8', at + 46, at + 46 + name)] = (
      method ? inflateRawSync(content) : content
    ).toString('utf8')
    at += 46 + name + extra + comment
  }
  return files
}
const words = (xml) =>
  xml
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'")
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&')
/** Every sheet as rows of plain values. */
function sheetsOf(buffer) {
  const files = unzip(buffer)
  const shared = [...(files['xl/sharedStrings.xml'] ?? '').matchAll(/<si>(.*?)<\/si>/gs)].map(([, text]) =>
    words([...text.matchAll(/<t[^>]*>(.*?)<\/t>/gs)].map((x) => x[1]).join(''))
  )
  const names = [...files['xl/workbook.xml'].matchAll(/<sheet [^>]*name="([^"]+)"/g)].map(([, name]) => name)
  return Object.fromEntries(
    names.map((name, i) => {
      const xml = files[`xl/worksheets/sheet${i + 1}.xml`]
      const rows = [...xml.matchAll(/<row [^>]*?(?:\/>|>(.*?)<\/row>)/gs)].map(([, row = '']) => {
        const cells = []
        for (const [, about, inside = ''] of row.matchAll(/<c ([^>]*?)(?:\/>|>(.*?)<\/c>)/gs)) {
          const value = /<v>(.*?)<\/v>/s.exec(inside)?.[1]
          // "I5" is the ninth cell. Empty ones are not in the file at all.
          const place = /r="([A-Z])\d+"/.exec(about)[1].charCodeAt(0) - 65
          if (/t="s"/.test(about)) cells[place] = shared[Number(value)]
          else if (/t="inlineStr"/.test(about))
            cells[place] = words(/<t[^>]*>(.*?)<\/t>/s.exec(inside)?.[1] ?? '')
          else if (value !== undefined) cells[place] = Number(value)
        }
        return cells
      })
      return [name, { rows, xml }]
    })
  )
}
const rupees = (value) => Math.round(value * 100)

/** Two years of made-up money, with notes in several scripts and one that looks like a formula. */
function twoYears() {
  const db = { ...sample(), bills: demoBills(), start: '2025-01-01', rows: [] }
  const notes = ['Lunch', 'किराने की दुकान', 'ಹಾಲು ಮತ್ತು ತರಕಾರಿ', formula, 'Petrol 🚗', 'அரிசி']
  let n = 0
  for (let i = 0; i < 24; i++) {
    const month = advance('2025-01', i)
    const at = { date: month + '-01', time: '10:00' }
    db.rows.push({ id: 's' + i, type: 'salary', amount: 8500000, note: 'Salary', ...at })
    for (let k = 0; k < 10; k++, n++)
      db.rows.push({
        ...{ id: 'e' + n, type: 'expense', cat: ['food', 'veg', 'car', 'house'][n % 4], level: n % 3 },
        ...{ amount: 15001 + ((n * 7919) % 380000), date: dayOf(month, 2 + k * 2), time: '13:00' },
        ...{ note: notes[n % 6], fixed: n % 4 === 3 },
      })
  }
  const loan = { type: 'borrow', amount: 12500000, date: '2025-06-10', time: '11:00', note: 'Sunita' }
  db.rows.push({ id: 'b1', due: '2027-06-01', ...loan })
  db.rows.push({ id: 'b2', type: 'repay', loan: 'b1', amount: 4000000, date: '2026-05-10', time: '11:00' })
  db.rows.push({ id: 'i1', type: 'invest', amount: 2500000, date: '2026-04-12', time: '11:00', note: '' })
  db.rows = db.rows.filter(({ date }) => date <= today)
  db.goals = [{ id: 'g1', name: 'ಮನೆ', target: 8000000, monthly: 500000, saved: 2500000 }]
  return db
}
const reportOf = (db, from, to) => makeReport(db, { from, to, today, name: 'Asha Rao', now })

test('a report has a name that is still clear in ten years', () => {
  for (const [from, to, title] of [
    ['2026-12-01', today, 'December 2026, so far'],
    ['2026-11-01', '2026-11-30', 'November 2026'],
    ['2026-11-01', '2026-11-20', '1 Nov 2026 to 20 Nov 2026'],
    ['2026-01-01', today, '2026, so far'],
    ['2025-01-01', '2025-12-31', '2025'],
    ['2026-04-01', today, 'Financial year 2026–27, so far'],
    ['2025-04-01', '2026-03-31', 'Financial year 2025–26'],
    ['2026-12-05', '2026-12-05', '5 Dec 2026'],
    ['2026-02-10', '2026-04-09', '10 Feb 2026 to 9 Apr 2026'],
  ])
    assert.equal(titleOf(from, to, today), title)
})

test('every figure is the one of the page Reports, and all parts add up', async () => {
  const db = twoYears()
  for (const [from, to] of [
    ['2026-12-01', today],
    ['2026-04-01', today],
    ['2025-04-01', '2026-03-31'],
    ['2025-06-05', '2025-06-20'],
  ]) {
    const report = reportOf(db, from, to)
    const page = summary(db, from, to)
    const { key } = report
    assert.deepEqual(
      [key.earned, key.spent, key.bills, key.everyday, key.cash, key.debt, key.invested],
      [page.salary + page.income, page.expense, page.fixed, page.everyday, page.cash, page.debt, page.invest]
    )
    const all = (list, name) => list.reduce((sum, item) => sum + item[name], 0)
    assert.equal(all(report.months, 'spent'), key.spent)
    assert.equal(all(report.months, 'earned'), key.earned)
    assert.equal(all(report.categories, 'amount'), key.spent)
    assert.equal(all(report.priorities, 'amount'), key.spent)
    assert.equal(all(report.loans, 'left'), key.debt)
    assert.equal(report.entries.length, page.rows.length)

    const text = byRules(report)
    const sheets = sheetsOf(await makeExcel(report, text))
    assert.deepEqual(Object.keys(sheets), [
      'Summary',
      'Months',
      'Categories',
      'Bills',
      'Loans',
      'Goals',
      'Entries',
    ])
    const last = (name) => sheets[name].rows.at(-1)
    assert.deepEqual(
      last('Months')
        .slice(0, 4)
        .map((x, i) => (i ? rupees(x) : x)),
      ['Total', key.earned, key.spent, key.kept]
    )
    assert.equal(rupees(last('Categories')[1]), key.spent)
    const [inside, out] = last('Entries').slice(7)
    assert.equal(rupees(out), key.spent + key.invested + key.repaid)
    assert.equal(rupees(inside), key.earned + key.borrowed)
    const summed = sheets.Entries.rows.slice(1, -1).reduce((sum, row) => sum + rupees(row[8] ?? 0), 0)
    assert.equal(summed, rupees(out))
  }
})

test('a year is compared with the same months last year, a month with the one before', () => {
  const db = twoYears()
  const before = (from, to) => reportOf(db, from, to).before?.name
  assert.equal(before('2026-04-01', today), '1 Apr 2025 to 27 Dec 2025')
  assert.equal(before('2026-01-01', today), '1 Jan 2025 to 27 Dec 2025')
  assert.equal(before('2026-11-01', '2026-11-30'), 'October 2026')
  assert.equal(before('2026-12-01', today), '1 Nov 2026 to 27 Nov 2026')
  assert.equal(before('2026-03-11', '2026-03-20'), '1 Mar 2026 to 10 Mar 2026')
  // Without records there is nothing to compare with, and nothing is made up.
  assert.equal(before('2025-01-01', '2025-12-31'), undefined)
})

test('in Excel a text is always a text, and numbers and days are real ones', async () => {
  const report = reportOf(twoYears(), '2026-04-01', today)
  const buffer = await makeExcel(report, byRules(report))
  const { Entries: entries } = sheetsOf(buffer)
  for (const xml of Object.values(unzip(buffer))) assert.ok(!/<f[ >]|<hyperlink/i.test(xml))
  const row = entries.rows.find((cells) => cells.includes(formula))
  assert.equal(typeof row[0], 'number')
  assert.equal(typeof row[8], 'number')
  assert.ok(entries.rows.some((cells) => cells.includes('ಹಾಲು ಮತ್ತು ತರಕಾರಿ')))
  assert.match(entries.xml, /<autoFilter/)
  // The first day of a sheet is the day in India, whatever time zone the server has.
  assert.equal(new Date((entries.rows[1][0] - 25569) * 86400000).toISOString().slice(0, 10), '2026-04-01')
  assert.match(unzip(buffer)['xl/styles.xml'], /##\\,##\\,##0\.00/)
})

test('a PDF opens, whatever is in it, and an empty time makes a short one', async () => {
  const pages = (buffer) => (buffer.toString('latin1').match(/\/Type \/Page\b(?!s)/g) ?? []).length
  const db = twoYears()
  const strange = [
    'x'.repeat(900),
    'ब'.repeat(300),
    '\u0000\u0007',
    '👩‍👩‍👧',
    'مرحبا',
    '漢字',
    '\ud83d',
    'a\u200db',
    '।',
    '⁣',
  ]
  strange.forEach((note, i) => (db.rows[i + 1] = { ...db.rows[i + 1], note }))
  const report = reportOf(db, '2025-01-01', today)
  const short = await makePdf(report, byRules(report))
  const long = await makePdf(report, byRules(report), { entries: true })
  for (const buffer of [short, long]) {
    assert.equal(buffer.toString('latin1', 0, 5), '%PDF-')
    assert.match(buffer.toString('latin1').slice(-10), /%%EOF/)
  }
  assert.ok(pages(short) >= 2 && pages(long) > pages(short))

  const nothing = reportOf(migrateLedger(fresh('2026-12-20')), '2026-12-01', today)
  assert.deepEqual([nothing.count, nothing.late, nothing.before], [0, '20 Dec 2026', null])
  assert.deepEqual(
    byRules(nothing).opening.map((x) => plain(x)),
    ['Nothing is recorded for this time.']
  )
  assert.equal(pages(await makePdf(nothing, byRules(nothing), { entries: true })), 1)
  assert.equal(sheetsOf(await makeExcel(nothing, byRules(nothing))).Entries.rows.length, 2)
  // The records can also begin after all of it.
  const early = reportOf(migrateLedger(fresh('2026-12-20')), '2026-01-01', '2026-01-31')
  assert.deepEqual([early.count, early.months, early.key.cash], [0, [], 0])
  await makePdf(early, byRules(early))
})

test('20,000 entries are no trouble', async () => {
  const db = twoYears()
  const { rows } = db
  db.rows = Array.from({ length: 20000 }, (_, i) => ({ ...rows[1 + (i % 9)], id: 'x' + i }))
  const report = reportOf(db, '2025-01-01', today)
  const before = process.memoryUsage().rss
  const started = performance.now()
  assert.equal(sheetsOf(await makeExcel(report, byRules(report))).Entries.rows.length, 20002)
  await makePdf(report, byRules(report), { entries: true })
  assert.ok(performance.now() - started < 30000)
  assert.ok(process.memoryUsage().rss - before < 400 * 1048576)
})

test('two a week, and the same one again for a day', async (t) => {
  const { store, close } = await startTest()
  t.after(close)
  const { _id: user } = await store.users.findOne().lean()
  // Thursday evening in India.
  const thursday = Date.parse('2026-12-24T16:00:00Z')
  const [hour, day] = [3600000, 86400000]
  const time = (n) => ({ from: '2026-0' + n + '-01', to: '2026-0' + n + '-20' })
  const refused = { status: 409, code: 'EXPORT_LIMIT', message: /new ones from Monday,? 28 December/ }
  assert.deepEqual(await limit.read(store, user, { now: thursday }), {
    used: 0,
    left: 2,
    most: 2,
    next: '2026-12-28',
    again: [],
  })
  // At the same moment, one report counts once and two count twice.
  await Promise.all([1, 1, 1].map((n) => limit.take(store, user, time(n), { now: thursday })))
  assert.equal((await limit.read(store, user, { now: thursday })).left, 1)
  const both = await Promise.allSettled(
    [2, 3, 4].map((n) => limit.take(store, user, time(n), { now: thursday }))
  )
  assert.equal(both.filter(({ status }) => status === 'fulfilled').length, 1)
  await assert.rejects(limit.take(store, user, time(5), { now: thursday + hour }), refused)
  // The first one is free for a day, and after that it counts like any other.
  await limit.take(store, user, time(1), { now: thursday + 23 * hour })
  await assert.rejects(limit.take(store, user, time(1), { now: thursday + 25 * hour }), refused)
  // Sunday night is still this week, and a minute after midnight in India it is the next one.
  const midnight = Date.parse('2026-12-27T18:30:00Z')
  assert.equal((await limit.read(store, user, { now: midnight - 60000 })).left, 0)
  assert.equal((await limit.read(store, user, { now: midnight })).left, 2)
  const { giveBack } = await limit.take(store, user, time(6), { now: midnight + day })
  assert.equal((await limit.read(store, user, { now: midnight + day })).left, 1)
  await giveBack()
  assert.equal((await limit.read(store, user, { now: midnight + day })).left, 2)
  // Another number counts at once, also for what was made before.
  await limit.take(store, user, time(7), { now: midnight + day })
  assert.equal((await limit.read(store, user, { most: 1, now: midnight + day })).left, 0)
  const one = { code: 'EXPORT_LIMIT', message: /^You have had your report for this week\./ }
  await assert.rejects(limit.take(store, user, time(8), { most: 1, now: midnight + day }), one)
  await limit.take(store, user, time(8), { most: 3, now: midnight + day })
  assert.equal((await limit.read(store, user, { most: 3, now: midnight + day })).left, 1)
})

test('AI may only call something "the most" that is', async () => {
  const db = twoYears()
  const report = reportOf(db, '2026-04-01', today)
  const { months, categories } = report
  const place = (list, name, better) =>
    list.reduce((best, item, i) => (better(item[name], list[best][name]) ? i : best), 0)
  const dear = place(months, 'spent', (a, b) => a > b)
  const cheap = place(months.slice(0, -1), 'spent', (a, b) => a < b)
  const middle = months.findIndex((_, i) => i !== dear && i !== cheap)
  const id = (i) => `m${i + 1}`
  const nameOf = (i) => months[i].name.split(' ')[0]
  const rises = place(categories, 'change', (a, b) => a > b)
  const write = async (findings, calculations = []) => {
    const answer = {
      calculations,
      opening: [{ text: 'You spent {spent}.', certain: true }],
      findings: findings.map((text) => ({ text, certain: true })),
      ideas: [],
    }
    const ask = async (task, input, { usable }) =>
      usable(answer) ? { value: answer } : { problem: 'unusable' }
    const me = { name: 'Asha Rao', assistant: { on: true, cloud: true, agreed: new Date(), terms } }
    const ledger = { _id: 'x', revision: 1 }
    const found = await wordsFor({ ai: { ask }, once: (key, work) => work(), me, ledger, db, report, today })
    return found.findings.map((x) => plain(x))
  }
  const gap = [{ id: 'gap', about: 'difference', op: 'subtract', a: id(middle), b: id(cheap) }]
  // The first one is what the real AI wrote about the second most expensive month.
  const wrong = [
    `${nameOf(middle)} spending was {${id(middle)}} making it the costliest month, which was {gap} more than the cheapest month, ${nameOf(cheap)}.`,
    `The cheapest month was ${nameOf(middle)} with {${id(middle)}}.`,
    `The most expensive month was ${nameOf(cheap)} with {${id(cheap)}}.`,
    'The largest category was {c2}.',
    `{c${rises === 0 ? 2 : 1}Change} was the largest rise.`,
    'Most of the money was earned: {earned}.',
  ]
  assert.deepEqual(await write(wrong.slice(0, 5), gap), [])
  assert.deepEqual(await write(wrong.slice(5)), [])
  const right = [
    `The most expensive month was ${nameOf(dear)} with {${id(dear)}}.`,
    `${nameOf(cheap)} was the cheapest month at {${id(cheap)}}.`,
    '{c1} went to the largest category, {c1Share} of all spending.',
    'At least {invested} was invested.',
    `${nameOf(middle)} cost {${id(middle)}}.`,
  ]
  assert.equal((await write(right)).length, right.length)
})

test('one after the other, and not too many in line', async () => {
  const inLine = createQueue(3)
  const steps = []
  const work = (name) => async () => {
    steps.push('begin ' + name)
    await new Promise((done) => setTimeout(done, 5))
    steps.push('end ' + name)
    if (name === 'a') throw Error('broken')
    return name
  }
  const all = Promise.allSettled(['a', 'b', 'c'].map((name) => inLine(work(name))))
  await assert.rejects(inLine(work('d')), { status: 503, code: 'BUSY' })
  assert.deepEqual(
    (await all).map(({ value, reason }) => value ?? reason.message),
    ['broken', 'b', 'c']
  )
  assert.deepEqual(steps, ['begin a', 'end a', 'begin b', 'end b', 'begin c', 'end c'])
  assert.equal(await inLine(work('e')), 'e')
})

test('the request', async (t) => {
  /** What AI would write. The second finding claims something wrong, and the third has a figure of its own. */
  const written = {
    calculations: [{ id: 'saving', about: 'half of the dining', op: 'divide', a: 'c1', b: '2' }],
    opening: [{ text: 'You spent {spent} and earned {earned}.', certain: true }],
    findings: [
      { text: '{c1} went to the largest category.', certain: true },
      { text: 'Spending is {nothing} higher.', certain: true },
      { text: 'You spent 5000 rupees on food.', certain: true },
    ],
    ideas: [{ text: 'Eating at home more often could keep {saving}.', certain: false }],
  }
  const answers = { report: () => written }
  const { config, owner, store, groq, close } = await startTest({ answers, exportsPerHour: 1000 })
  t.after(close)
  const client = createClient(config)
  await client('auth/sessions', { email: owner.email, password: owner.password }, { status: 201 })
  const month = { from: '2026-12-01', to: today }
  await client('exports', { ...month, format: 'pdf' }, { status: 404 })
  const { data } = await client('imports/validate', { ledger: twoYears() })
  await client('imports/' + data.importId + '/commit', { confirmed: true }, { status: 201 })
  const make = async (body, status = 201) => client('exports', { ...month, ...body }, { status })
  const textOf = ({ file }) =>
    sheetsOf(Buffer.from(file, 'base64'))
      .Summary.rows.flat()
      .filter((x) => typeof x === 'string')
  const again = () => store.exports.deleteMany({})

  await t.test('without AI the rules write, and nothing says otherwise', async () => {
    const { data } = await make({ format: 'excel' })
    assert.equal(data.name, 'moneymanager-2026-12-01-to-2026-12-27.xlsx')
    assert.deepEqual([data.left, data.again], [1, [month]])
    assert.ok(textOf(data).some((line) => /came in and .* was spent/.test(line)))
    assert.ok(!textOf(data).some((line) => /\bAI\b/.test(line)))
    assert.equal(groq.calls.length, 0)
    const { data: pdf } = await make({ format: 'pdf', entries: true })
    assert.equal(Buffer.from(pdf.file, 'base64').toString('latin1', 0, 5), '%PDF-')
    // The same time as another kind of file is the same report.
    assert.equal(pdf.left, 1)
  })

  await t.test('with AI it gets totals only, and every sentence is checked', async () => {
    await again()
    await client('assistant/settings', { on: true, cloud: true }, { method: 'PATCH' })
    const { data } = await make({ format: 'excel' })
    const lines = textOf(data)
    const spent = summary(twoYears(), month.from, month.to)
    assert.ok(lines.some((line) => line.startsWith('You spent ₹') && line.includes(' and earned ₹85,000')))
    assert.ok(lines.includes('Written by AI from the totals. Every figure was worked out by MoneyManager.'))
    assert.ok(lines.some((line) => /^Eating at home more often could keep ₹/.test(line)))
    assert.ok(!lines.some((line) => /5000|nothing/.test(line)))
    assert.ok(spent.expense > 0)
    const sent = JSON.stringify(groq.calls[0].input)
    // What AI compares with is what the tables compare with, and nothing in it is only for today.
    const { before } = reportOf(twoYears(), month.from, month.to)
    assert.ok(sent.includes(`spentBefore=${Math.round(before.spent / 100)} before`))
    assert.ok(!/until the month ends|next salary|days left|usual day/.test(sent))
    for (const secret of ['Sunita', owner.name, 'Lunch', 'HYPERLINK', 'किराने', 'Petrol'])
      assert.ok(!sent.includes(secret), secret)
    // Both files say the same, and AI is asked once.
    await make({ format: 'pdf' })
    assert.equal(groq.calls.length, 1)
  })

  await t.test('AI that is busy or writes nonsense changes nothing about the file', async () => {
    for (const answer of [
      undefined,
      { ...written, opening: [{ text: 'It cost 7 rupees.', certain: true }] },
    ]) {
      await again()
      groq.answers.report = () => answer
      await client('entries', { type: 'income', amount: answer ? 1 : 2, date: today, time: '09:00' })
      const lines = textOf((await make({ format: 'excel' })).data)
      assert.ok(lines.some((line) => /came in and/.test(line)) && !lines.some((line) => /\bAI\b/.test(line)))
    }
  })

  await t.test('the third is refused, and a file that failed does not count', async () => {
    await again()
    const other = (n) => ({ from: `2026-0${n}-01`, to: `2026-0${n}-28`, format: 'excel' })
    const said = t.mock.method(console, 'error', () => {})
    const { find } = store.entries
    store.entries.find = () => {
      throw TypeError('no')
    }
    await make(other(1), 500)
    store.entries.find = find
    said.mock.restore()
    assert.equal((await client('exports')).data.left, 2)
    await make(other(1))
    await make(other(2))
    const { error } = await make(other(3), 409)
    assert.equal(error.code, 'EXPORT_LIMIT')
    assert.match(error.message, /^You have had your 2 reports for this week\. There are new ones from Monday/)
    assert.equal((await client('exports')).data.left, 0)
  })

  await t.test('only days that have been, and only after the password', async () => {
    await again()
    for (const body of [
      { to: '2026-12-28' },
      { from: '2026-12-27', to: '2026-12-01' },
      { from: '2010-01-01' },
      { format: 'word' },
      { user: 'x' },
    ])
      await make({ format: 'pdf', ...body }, 422)
    await store.sessions.updateMany({}, { $set: { created: new Date(Date.now() - 3600000) } })
    assert.equal((await make({ format: 'pdf' }, 403)).error.code, 'REAUTH')
    assert.equal((await client('exports')).data.left, 2)
    await client('auth/confirm', { password: owner.password })
    await make({ format: 'pdf' })
  })

  await t.test('no file is kept, and nothing is left of an erased account', async () => {
    const [kept, ...rest] = await store.exports.find().lean()
    assert.equal(rest.length, 0)
    assert.deepEqual(Object.keys(kept.made[0]).sort(), ['at', 'from', 'id', 'to'])
    await store.users.updateOne({ _id: kept._id }, { $set: { removed: new Date(0) } })
    await eraseAccount(store, kept._id)
    assert.equal(await store.exports.countDocuments(), 0)
  })
})
