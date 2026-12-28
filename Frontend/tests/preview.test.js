import test from 'node:test'
import assert from 'node:assert/strict'
import {
  fixture,
  pattern,
  bounds,
  projection,
  today,
  start,
  dueNext,
  suggestion,
  readEntries,
  batch,
  setupValues,
  billDrafts,
} from '../src/features/preview/sample.js'
import { examples, respond, compare } from '../src/features/preview/answers.js'
import { money, summary, sum } from '../src/domain/model.js'
import { slot, recordBill, unpaid } from '../src/domain/bills.js'
import { isLedger } from '../src/domain/storage.js'

test('exact money and equivalent elapsed calendar periods', () => {
  assert.deepEqual([0, 950, 12500000, 123456789, -125000].map(money), [
    '₹0',
    '₹9.50',
    '₹1,25,000',
    '₹12,34,567.89',
    '−₹1,250',
  ])
  assert.equal(bounds('2026-12-20').until, '2026-11-20')
  assert.equal(bounds('2024-03-31').until, '2024-02-29')
  assert.equal(bounds('2026-03-31').until, '2026-02-28')
  assert.equal(bounds(today, true).until, '2026-11-30')
})
test('same ledger reconciles every answer and trend', () => {
  const db = fixture(),
    data = summary(db, start, today)
  assert.ok(isLedger(db))
  assert.deepEqual(
    [data.expense, data.left, data.cash, data.debt, data.everyday, data.fixed],
    [2100000, 400000, 2000000, 100000, 1300000, 800000]
  )
  const a = respond(db, examples[0])
  assert.equal(a.metrics[0].rows.length, 1)
  assert.equal(a.metrics[0].rows[0].note, 'December rent')
  const c = compare(db)
  assert.equal(
    c.groups.reduce((s, g) => s + g.diff, 0),
    120000
  )
  for (const q of examples)
    for (const m of respond(db, q).metrics || []) if (m.rows) assert.equal(sum(m.rows), m.value)
  db.rows = db.rows.filter((r) => r.id !== 's4')
  assert.match(compare(db).text, /down/)
})
test('topic spans follow-ups and uses strict thresholds', () => {
  const db = fixture(),
    food = respond(db, examples[2])
  const prior = respond(db, 'What about last month?', food.topic)
  const dining = respond(db, 'Only restaurants.', prior.topic)
  assert.deepEqual(
    [food, prior, dining].map((a) => a.metrics[0].value),
    [880000, 850000, 530000]
  )
  assert.ok(dining.metrics[0].rows.every((r) => r.cat === 'food' && r.date.startsWith('2026-11')))
  db.rows.push({ ...dining.metrics[0].rows[0], id: 'boundary', date: today, amount: 50000 })
  const over = respond(db, examples[4])
  assert.equal(over.metrics[0].value, 286000)
  assert.equal(over.metrics[0].rows.length, 4)
})
test('forecast excludes expenses already paid, recognises shortfall and missing pay day', () => {
  const db = fixture(),
    cash = summary(db, start, today).cash
  assert.equal(projection(db, cash, 500000, 0).left, 1320100)
  assert.ok(projection(db, -100, 500000, 0).left < 0)
  assert.equal(projection(fixture('Start empty'), 0, 0, 0), null)
  assert.match(compare(fixture('Start empty'), today, true).source, /No income/)
  const no = fixture('No budget')
  assert.match(compare(no, today, true).text, /no limit/)
  no.plans = [{ since: '2026-12', budget: 0 }]
  assert.match(compare(no, today, true).text, /above budget/)
  assert.match(compare(db, '2026-10-20').text, /enough history/)
})
test('scheduled, variable, pending, unscheduled, duplicate and missed occurrences', () => {
  const db = fixture()
  const { from, to, items } = dueNext(db)
  assert.deepEqual([from, to, items.length, items[0].amount], ['2026-12-28', '2027-01-03', 1, 79900])
  assert.deepEqual(
    db.bills.map((b) => [0, 1, 2].map((i) => slot(b, i))),
    [
      ['2026-12-29', '2027-01-29', '2027-02-28'],
      ['2027-01-05', '2027-03-05', '2027-05-05'],
      ['2027-01-14', '2027-04-14', '2027-07-14'],
    ]
  )
  const drafts = billDrafts(examples[9])
  assert.deepEqual(
    drafts.map((t) => [t.start, t.amount, t.variable]),
    [
      ['2026-12-29', 79900, false],
      ['', 120000, true],
      ['', null, true],
    ]
  )
  assert.equal(slot(billDrafts('LPG when I refill')[0], 0), null)
  assert.ok(unpaid(fixture('Overdue'), today)[0].due < today)
  const item = unpaid(db, today).find((i) => i.b.template === 0)
  const fields = { date: today, time: '17:48', amount: 134600, level: 0 }
  const paid = recordBill(db, item, fields, today)
  assert.equal(summary(paid, start, today).expense, 2234600)
  assert.throws(() => recordBill(paid, item, fields, today))
  assert.equal(summary(db, start, today).expense, 2100000)
})
test('patterns need three real payments and stop when scheduled', () => {
  const db = fixture()
  assert.equal(pattern(db).length, 3)
  db.bills.push({ ...db.bills[0], name: 'Fruit box' })
  assert.equal(pattern(db).length, 0)
})
test('specific rules precede keywords, archived categories are ignored and Amazon is ambiguous', () => {
  const db = fixture(),
    rules = { 'whey protein': 'health' }
  assert.equal(suggestion('whey protein', db, {}).cat, 'grocery')
  assert.equal(suggestion('whey protein chocolate', db, rules).cat, 'health')
  db.cats.find((c) => c.id === 'health').archived = true
  assert.equal(suggestion('whey protein', db, rules).cat, 'grocery')
  assert.equal(suggestion('Amazon ₹1,499', db, rules).cat, undefined)
})
test('review is atomic and never invents priority, salary or duplicate payments', () => {
  const db = fixture(),
    rows = readEntries(examples[11], db, {})
  assert.equal(rows[0].date, '2026-12-26')
  assert.throws(() => batch(db, rows))
  rows.forEach((r) => (r.level = '1'))
  const changed = batch(db, rows)
  assert.equal(summary(changed, start, today).expense, 2197000)
  assert.throws(() => batch(changed, rows), /duplicate/)
  const paid = readEntries('Paid ₹9,500 rent and ₹799 for Wi-Fi', db, {})
  paid.forEach((r) => (r.level = '0'))
  const linked = batch(db, paid)
  assert.equal(linked.rows.filter((r) => r.bill).length, 1)
  assert.equal(summary(linked, start, today).expense, 3129900)
  assert.throws(() => batch(db, readEntries('Received salary of ₹40,000', db, {})), /salary/i)
  assert.equal(setupValues(examples[10]).saving, '10000')
  assert.equal(isLedger(changed), true)
})

test('a matching payment links once without creating a second expense', () => {
  const db = fixture()
  const r = readEntries('Paid ₹799 for Wi-Fi', db, {})[0]
  r.level = '0'
  const first = batch(db, [{ ...r, link: false, cat: 'house' }])
  const existingId = first.rows.at(-1).id
  assert.throws(() => batch(first, [r]), /matching expense/)
  const linked = batch(first, [{ ...r, existingId }])
  assert.equal(summary(linked, start, today).expense, 2179900)
  assert.equal(linked.rows.find((x) => x.id === existingId).bill.name, 'Home Wi-Fi')
  assert.throws(() => batch(linked, [r], true), /already linked/)
  assert.throws(() => batch(db, [r, r], true), /already linked/)
})
test('wording variants and unsupported schedules cannot silently become monthly', () => {
  const db = fixture()
  assert.match(respond(db, 'Why is spending pace lower than my expenses?').text, /8,000/)
  assert.equal(respond(db, 'Show restaurant spending more than ₹500').metrics[0].value, 286000)
  assert.deepEqual(billDrafts('LPG every two weeks'), [])
  assert.equal(billDrafts('Wi-Fi ₹799 every 6 months')[0].interval, 6)
  assert.equal(billDrafts('LPG annually')[0].interval, 12)
})
