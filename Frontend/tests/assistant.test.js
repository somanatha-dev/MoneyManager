// The rules the assistant shares with every screen. All of them work without a server or a model.
import test from 'node:test'
import assert from 'node:assert/strict'
import { slot } from '../src/domain/bills.js'
import { billsFrom, entriesFrom, readBills, readEntries, readGoal, readSetup } from '../src/domain/describe.js'
import { evidence, plain, rupees, say } from '../src/domain/evidence.js'
import {
  asFilters,
  asScope,
  clearFilters,
  filterChips,
  initialFilters,
  placeOf,
  searchFor,
} from '../src/domain/filters.js'
import { budgetPlan, forecast, goalPlan, isReached } from '../src/domain/forecast.js'
import { readAmounts, readFilter, readPeriod } from '../src/domain/language.js'
import { findMatches, sum } from '../src/domain/model.js'
import { dayHints, observe } from '../src/domain/observe.js'
import { billFrom, findRepeats } from '../src/domain/repeats.js'
import { migrateLedger } from '../src/domain/storage.js'
import { remembered, suggestCategory, toRemember } from '../src/domain/suggest.js'
import { demoBills, sample } from './fixtures/ledger.js'

const today = '2026-12-27'
const ledger = () => {
  const db = migrateLedger({ ...sample(), bills: demoBills() })
  db.cats.push({ id: 'fit', name: 'Health & Fitness', level: 0 }, { id: 'groc', name: 'Groceries', level: 0 })
  return db
}
const spend = (date, amount, note, cat, more = {}) => ({
  ...{ id: note + date, type: 'expense', date, time: '09:00', amount: amount * 100, note, cat, level: 0, fixed: false },
  ...more,
})
const read = (text, db = ledger()) =>
  readEntries(text, db, today).map(({ type, note, raw, date, cat }) => [type, note, raw, date, cat])

test('amounts and periods are read the way people write them', () => {
  const amounts = (text) => readAmounts(text).map(({ value }) => value / 100)
  assert.deepEqual(amounts('₹1,250.50 and rs 90'), [1250.5, 90])
  assert.deepEqual(amounts('80k laptop'), [80000])
  assert.deepEqual(amounts('1.5 lakh'), [150000])
  const span = (text) => {
    const { from, to } = readPeriod(text, today)
    return [from, to]
  }
  assert.deepEqual(span('last month'), ['2026-11-01', '2026-11-30'])
  assert.deepEqual(span('this month'), ['2026-12-01', today])
  assert.deepEqual(span('yesterday'), ['2026-12-26', '2026-12-26'])
  assert.equal(readPeriod('coffee', today), null)
})

test('a sentence becomes one row for each thing, and only with what was said', () => {
  assert.deepEqual(read('₹850 groceries yesterday and ₹120 auto today'), [
    ['expense', 'Groceries', '850', '2026-12-26', 'groc'],
    ['expense', 'Auto', '120', today, 'car'],
  ])
  // One day said at the end counts for both, but a comma keeps them apart.
  assert.deepEqual(
    read('250 lunch and 90 auto yesterday').map((row) => row[3]),
    ['2026-12-26', '2026-12-26']
  )
  assert.deepEqual(
    read('250 lunch, 90 auto yesterday').map((row) => row[3]),
    [today, '2026-12-26']
  )
  assert.equal(read('got 500 refund')[0][0], 'income')
  assert.equal(read('invested 5000 in mutual fund')[0][0], 'invest')
  assert.equal(read('paid the cook 3000 salary')[0][0], 'expense')
  assert.equal(read('something odd 300')[0][4], '')
  assert.deepEqual(read('no amount here'), [])
})

test('rows are checked before they are saved', () => {
  const db = ledger()
  const [row] = readEntries('200 lunch', db, today)
  const [saved] = entriesFrom([row], db, today, '21:30')
  assert.deepEqual([saved.amount, saved.date, saved.cat, saved.time], [20000, today, 'food', '21:30'])
  assert.throws(() => entriesFrom([], db, today, '21:30'), /at least one/)
  assert.throws(() => entriesFrom([{ ...row, raw: '0' }], db, today, '21:30'), /amount/)
  assert.throws(() => entriesFrom([{ ...row, date: '2026-12-28' }], db, today, '21:30'), /up to today/)
  assert.throws(() => entriesFrom([{ ...row, cat: '' }], db, today, '21:30'), /category/i)
})

test('three bills in one sentence stay apart, and nothing missing is made up', () => {
  const db = { ...ledger(), bills: [] }
  const bills = readBills(
    'Wi-Fi ₹799 monthly on the 29th, electricity about ₹1,200 every two months, LPG every three months',
    db,
    today
  )
  assert.deepEqual(
    bills.map((b) => [b.interval, b.amount, !!b.variable, b.start]),
    [
      [1, 79900, false, '2026-12-29'],
      [2, 120000, true, ''],
      [3, null, true, ''],
    ]
  )
  assert.throws(() => billsFrom(bills, db), /first due date/)
  const [wifi] = billsFrom([bills[0]], db)
  assert.deepEqual(
    [0, 1, 2].map((i) => slot(wifi, i)),
    ['2026-12-29', '2027-01-29', '2027-02-28']
  )
  // A second one of the same name needs a decision.
  const again = { ...ledger(), bills: [{ ...wifi, id: 'old', status: 'active' }] }
  assert.throws(() => billsFrom([bills[0]], again), /already scheduled/)
  assert.equal(billsFrom([{ ...bills[0], replace: 'old' }], again).length, 1)
})

test('goals and starting plans are read, and an exact plan is worked out', () => {
  const goal = readGoal('Save ₹80,000 for a laptop at ₹5,000 monthly.')
  assert.deepEqual([goal.name, goal.target, goal.monthly], ['Laptop', 8000000, 500000])
  assert.equal(goalPlan({ ...goal, saved: 0 }, today).count, 16)
  assert.equal(goalPlan({ target: 1000000, monthly: 300000, saved: 200000 }, today).count, 3)
  assert.equal(isReached({ target: 100, saved: 100 }), true)
  const setup = readSetup('Salary 60000 on the 1st, rent 15000, food 8000, save 10000', today)
  assert.deepEqual([setup.salary, setup.payday, setup.saving].map(String), ['60000', '1', '10000'])
})

test('what is left before payday takes off everything that is known, once', () => {
  const db = ledger()
  const plain = forecast(db, today)
  // ₹20,000 cash, ₹799 Wi-Fi and ₹1,000 owed to Aarav.
  assert.deepEqual([plain.cash, plain.fixed, plain.owed, plain.left], [2000000, 79900, 100000, 1820100])
  assert.equal(forecast(db, today, { cost: 500000 }).left, 1320100)
  db.goals = [{ id: 'g', name: 'Laptop', target: 8000000, monthly: 500000, saved: 0 }]
  assert.equal(forecast(db, today).left, 1320100)
  assert.equal(forecast({ ...db, rates: [] }, today), null)
  const plan = budgetPlan(ledger(), today)
  assert.deepEqual([plan.month, plan.budget], ['2027-01', 2500000])
})

test('a remembered category comes first, then own habits, and shops that sell everything are never guessed', () => {
  const db = ledger()
  assert.equal(suggestCategory('Lunch', db).cat, 'food')
  assert.equal(suggestCategory('gym', db).cat, 'fit')
  assert.equal(suggestCategory('xyzzy', db), null)
  assert.equal(suggestCategory('Amazon', db).cat, undefined)
  assert.equal(toRemember(db, 'whey protein 2kg', 'fit'), 'whey protein')
  db.hints = [{ id: 'h', words: 'whey protein', cat: 'fit' }]
  assert.equal(suggestCategory('Whey-Protein 1 kg', db).cat, 'fit')
  assert.equal(toRemember(db, 'whey protein', 'fit'), '')
  assert.equal(toRemember(db, 'Lunch', 'food'), '')
  assert.equal(toRemember(db, '', 'food'), '')
  db.cats.find(({ id }) => id === 'fit').archived = true
  assert.equal(remembered(db, 'whey protein'), null)
})

test('payments a steady time apart are a repeat, and ordinary shopping is not', () => {
  const db = ledger()
  const months = ['10', '11', '12']
  db.rows = [
    ...months.map((m) => spend(`2026-${m}-18`, 1800, 'Yoga studio', 'fit')),
    ...months.flatMap((m) => ['03', '17'].map((d) => spend(`2026-${m}-${d}`, 60, 'Milk', 'groc'))),
    ...months.map((m, i) => spend(`2026-${m}-${['02', '15', '26'][i]}`, 500, 'Bakery', 'food')),
  ]
  const found = findRepeats(db, today)
  assert.deepEqual(
    found.map(({ name, interval, next, amount }) => [name, interval, next, amount]),
    [['Yoga studio', 1, '2027-01-18', 180000]]
  )
  assert.deepEqual(findRepeats(db, today, [found[0].key]), [])
  const bill = billFrom(found[0])
  assert.deepEqual([bill.name, bill.start, bill.interval], ['Yoga studio', '2027-01-18', 1])
  assert.deepEqual(findRepeats({ ...db, bills: [{ ...bill, id: 'y', status: 'active' }] }, today), [])
  // The 31st and the end of February are the same day of the month.
  db.rows = ['2026-12-31', '2027-01-31', '2027-02-28'].map((date) => spend(date, 900, 'Club', 'fit'))
  assert.equal(findRepeats(db, '2027-03-05')[0].next, '2027-03-31')
})

test('observations name their entries, can be dismissed, and are never made up', () => {
  const db = ledger()
  const [first] = observe(db, today)
  assert.match(plain(first.text), /Fruit is ₹1,600 higher/)
  assert.equal(sum(evidence(db, first.filter)), 160000)
  assert.ok(!observe(db, today, { dismissed: [first.key] }).some(({ key }) => key === first.key))
  assert.deepEqual(observe({ ...db, rows: [] }, today), [])
})

test('the nightly review points at doubles, habits and bills of that day', () => {
  const db = ledger()
  const habit = ['20', '21', '22', '23', '24', '25'].map((d) => spend(`2026-12-${d}`, 60, 'Milk', 'groc'))
  const twins = ['16:05', '16:00'].map((time) => spend(today, 40, 'Tea', 'food', { id: time, time }))
  db.rows = [...habit, ...twins]
  const hints = dayHints(db, today, today)
  assert.deepEqual(
    hints.twins.map((pair) => pair.map(({ time }) => time)),
    [['16:00', '16:05']]
  )
  assert.deepEqual(
    hints.usual.map(({ note }) => note),
    ['Milk']
  )
  db.rows.push(spend(today, 60, 'Milk', 'groc'))
  assert.deepEqual(dayHints(db, today, today).usual, [])
  assert.deepEqual(
    dayHints(db, '2026-12-29', '2026-12-29').bills.map(({ b }) => b.name),
    ['Home Wi-Fi']
  )
})

test('a searched sentence becomes filters that can be taken off one by one', () => {
  const db = ledger()
  const { filters, chips } = searchFor(db, 'dining over 300 last month', today)
  assert.deepEqual(
    chips.map(({ label }) => label),
    ['November', 'Dining', 'Over ₹300']
  )
  const rows = findMatches(db.rows, db, filters)
  assert.ok(rows.length && rows.every((row) => row.cat === 'food' && row.amount > 30000 && row.date < '2026-12-01'))
  // Exactly ₹300 is not over ₹300.
  db.rows.push(spend('2026-11-20', 300, 'Edge', 'food'))
  assert.equal(findMatches(db.rows, db, filters).length, rows.length)
  assert.equal(
    findMatches(db.rows, db, searchFor(db, 'dining at least 300 last month', today).filters).length,
    rows.length + 1
  )
  assert.equal(searchFor(db, 'Dining', today), null)
  assert.equal(searchFor(db, 'cricket bat', today), null)
  assert.equal(readFilter(db, 'cricket bat', today), null)
  assert.deepEqual(placeOf(filters, today).month, '2026-11')
  assert.deepEqual([placeOf(filters, today).filters.from, placeOf(filters, today).filters.over], ['', 30000])
  const without = clearFilters(filters, ['over'])
  assert.equal('over' in without, false)
  assert.deepEqual(filterChips(initialFilters, db, today), [])
})

test('Activity and an answer mean the same entries', () => {
  const db = ledger()
  const span = { from: '2026-12-01', to: today }
  const filters = { ...initialFilters, cat: 'food', type: 'expense' }
  const rows = findMatches(
    db.rows.filter((r) => r.date >= span.from && r.date <= today),
    db,
    filters
  )
  assert.deepEqual(
    evidence(db, asScope(filters, rows, span))
      .map(({ id }) => id)
      .sort(),
    rows.map(({ id }) => id).sort()
  )
  assert.ok(rows.length)
  const scope = asScope({ ...initialFilters, q: 'dinner' }, rows, span)
  assert.equal(scope.ids.length, rows.length)
  assert.equal(asFilters(scope), null)
  assert.equal(asFilters({ types: ['expense'], cats: ['food'], over: 50000 }).over, 50000)
})

test('hidden amounts are hidden everywhere in a text', () => {
  const text = say`You spent ${rupees(480000)} on Dining, ${rupees(50000, true)} more.`
  assert.equal(plain(text), 'You spent ₹4,800 on Dining, +₹500 more.')
  assert.ok(!/\d/.test(plain(text, true)))
})
