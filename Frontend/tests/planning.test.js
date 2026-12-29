import test from 'node:test'
import assert from 'node:assert/strict'
import { allowance, dayIsOver, nextPayday } from '../src/domain/allowance.js'
import { billCards, billIcon, payments, templateFor } from '../src/domain/billCards.js'
import { amend, recordBill, retire, rule, unpaid } from '../src/domain/bills.js'
import {
  categoryLook,
  exactCategory,
  guessIcon,
  matchCategories,
  newCategory,
  parseQuick,
  rankCategories,
  withCategory,
} from '../src/domain/categories.js'
import { fresh, label, money } from '../src/domain/model.js'
import { validEmail } from '../src/domain/people.js'
import { demoBills, demoDate, sample as rawSample } from './fixtures/ledger.js'

const sample = () => ({ ...rawSample(), bills: demoBills() })

test('the daily amount keeps bill money aside and shares the rest over the days left', () => {
  const share = allowance(sample(), demoDate)
  assert.equal(share.free, share.budget - share.spent - share.kept)
  assert.equal(share.free, 320100)
  assert.equal(share.left, 5)
  assert.equal(share.daily, 64000)
  // Tomorrow's share leaves today out.
  const evening = allowance(sample(), demoDate, true)
  assert.equal(evening.left, 4)
  assert.equal(evening.daily, 80000)
})

test('a finished day is one marked complete, or any day after nine in the evening', () => {
  const db = sample()
  delete db.reviewed[demoDate]
  assert.equal(dayIsOver(db, demoDate, '20:59'), false)
  assert.equal(dayIsOver(db, demoDate, '21:00'), true)
  db.reviewed[demoDate] = true
  assert.equal(dayIsOver(db, demoDate, '08:00'), true)
})

test('no limit gives no daily amount, and overspending never shows a negative one', () => {
  assert.equal(allowance(fresh('2026-12-01'), demoDate), null)
  const db = sample()
  db.plans = [{ since: '2026-12', budget: 100000, fixed: 0 }]
  const share = allowance(db, demoDate)
  assert.ok(share.free < 0)
  assert.equal(share.daily, 0)
})

test('the last day of a month still counts itself', () => {
  const share = allowance(sample(), '2026-12-31', true)
  assert.equal(share.left, 1)
  assert.equal(share.lastDayOnly, true)
})

test('payday moves to the next month once it has come', () => {
  const db = fresh('2026-12-01')
  assert.equal(nextPayday(db, '2026-12-10'), '')
  db.rates = [{ since: '2026-12', salary: 5000000, payday: 31 }]
  assert.equal(nextPayday(db, '2026-12-10'), '2026-12-31')
  assert.equal(nextPayday(db, '2027-01-31'), '2027-02-28')
})

test('categories are ordered by how many entries they have, then by the newest', () => {
  const row = (id, cat, date) => ({ id, cat, date, time: '10:00', type: 'expense', amount: 100 })
  const db = {
    ...fresh('2026-12-01'),
    rows: [
      row('1', 'food', '2026-12-01'),
      row('2', 'car', '2026-12-02'),
      row('3', 'car', '2026-12-03'),
      row('4', 'veg', '2026-12-04'),
      { ...row('5', 'fruit', '2026-12-05'), type: 'invest' },
    ],
  }
  assert.deepEqual(
    rankCategories(db)
      .slice(0, 3)
      .map((cat) => [cat.id, cat.count]),
    [
      ['car', 2],
      ['veg', 1],
      ['food', 1],
    ]
  )
  db.cats = db.cats.map((cat) => (cat.id === 'car' ? { ...cat, archived: true } : cat))
  assert.ok(!rankCategories(db).some((cat) => cat.id === 'car'))
})

test('typed words find a category that exists, or make one with a fitting icon', () => {
  const db = sample()
  assert.deepEqual(
    matchCategories(db, 'auto').map((cat) => cat.id),
    ['car']
  )
  assert.equal(matchCategories(db, 'din')[0].id, 'food')
  assert.deepEqual(matchCategories(db, 'toys'), [])
  assert.equal(exactCategory(db, '  dining ').id, 'food')
  for (const [word, icon] of [
    ['Toys', 'toy'],
    ['gym', 'gym'],
    ['Petrol', 'fuel'],
    ['Pets', 'paw'],
    ['Taxi', 'car'],
    ['Medicines', 'med'],
    ['Auto', 'car'],
    ['Zzz', 'tag'],
  ])
    assert.equal(guessIcon(word), icon, word)
  const toys = newCategory(db, 'new', '  toys   for   kids ')
  assert.equal(toys.name, 'Toys for kids')
  assert.equal(toys.icon, 'toy')
  const next = withCategory(db, toys)
  assert.equal(next.cats.length, db.cats.length + 1)
  assert.equal(withCategory(next, toys), next)
  assert.equal(categoryLook(next.cats.at(-1)).icon, 'toy')
  // Ledgers saved before icons existed still get a look for each category.
  assert.ok(categoryLook({ id: 'old', name: 'Books' }).icon && categoryLook({ id: 'old', name: 'Books' }).tint)
})

test('one line of text splits into an amount and what it was', () => {
  assert.deepEqual(parseQuick('450 toys'), { amount: '450', words: 'toys' })
  assert.deepEqual(parseQuick('toys ₹1,450.50'), { amount: '1450.50', words: 'toys' })
  assert.deepEqual(parseQuick('toys'), { amount: '', words: 'toys' })
  assert.deepEqual(parseQuick('450'), { amount: '450', words: '' })
})

test('there is one card for each bill, and its key changes when its next date does', () => {
  const db = sample()
  const cards = (ledger) => billCards(ledger, unpaid(ledger, demoDate))
  const first = cards(db)
  assert.equal(first.length, new Set(db.bills.map((b) => b.group)).size)
  assert.equal(first[0].b.name, 'Home Wi-Fi')

  const skipped = cards(amend(db, first[0].item, { skip: true })).find((card) => card.group === first[0].group)
  assert.notEqual(skipped.key, first[0].key)
  assert.equal(skipped.item.due, '2027-01-29')

  const paid = recordBill(
    db,
    first[0].item,
    { amount: 79900, date: demoDate, time: '10:00', cat: null, level: 0 },
    demoDate
  )
  assert.equal(payments(paid, first[0].group).length, 1)

  const paused = cards(retire(db, first[0].b, demoDate, 'paused'))
  assert.equal(paused.length, first.length)
  assert.equal(paused.find((card) => card.group === first[0].group).paused, true)
  assert.equal(cards(retire(db, first[0].b, demoDate, 'ended')).length, first.length - 1)
})

test('a bill name picks its template and icon', () => {
  assert.equal(templateFor('Airtel broadband'), 1)
  assert.equal(templateFor('BESCOM power'), 0)
  assert.equal(templateFor('Gym'), 7)
  assert.equal(billIcon({ ...rule(), name: 'Gym' }), 'gym')
  assert.equal(billIcon({ ...rule(), name: 'Something' }), 'calendar')
})

test('an account needs a whole email address', () => {
  assert.ok(validEmail(' a@b.co '))
  assert.ok(!validEmail('a@b') && !validEmail('name'))
})

// They are written out by hand, because asking the system for each one made pages slow.
test('dates and amounts look the way the system writes them', () => {
  const styles = [
    { day: 'numeric', month: 'short' },
    { month: 'long' },
    { month: 'long', year: 'numeric' },
    { weekday: 'long' },
    { weekday: 'short', day: 'numeric', month: 'short' },
    { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' },
  ]
  const dates = ['2024-02-29', '2025-01-01', '2026-05-09', '2026-09-30', '2026-12-27']
  for (const date of dates)
    for (const style of styles) {
      const written = new Date(date + 'T00:00:00Z').toLocaleDateString('en-GB', { ...style, timeZone: 'UTC' })
      assert.equal(label(date, style), written)
    }
  assert.equal(label('2026-12-27'), '27 Dec')
  assert.equal(label('2026-09', { month: 'short' }), 'Sept')
  for (const paise of [0, 5, 50, 100, 99999, 100000, 12345678, 1000000000]) {
    const minimumFractionDigits = paise % 100 ? 2 : 0
    const written = '₹' + (paise / 100).toLocaleString('en-IN', { minimumFractionDigits, maximumFractionDigits: 2 })
    assert.equal(money(paise), written)
    if (paise) assert.equal(money(-paise), '−' + written)
  }
})
