import test from 'node:test'
import assert from 'node:assert/strict'
import {
  caretIn,
  changeEntry,
  clock,
  dayOf,
  dueReview,
  effective,
  expenses,
  findMatches,
  formatAmount,
  fresh,
  grouped,
  levels,
  ofType,
  outstanding,
  parseAmount,
  periods,
  ratio,
  sum,
  summary,
  typeAmount,
  upsert,
} from '../src/domain/model.js'
import { sample } from './fixtures/ledger.js'

const december = ['2026-12-01', '2026-12-27']
const incomes = sample()
const iceCream = incomes.rows.find((row) => row.note === 'Ice cream')
const paise = (rupees) => rupees * 100

test('reconciles the December acceptance fixture to integer paise', () => {
  const data = summary(incomes, ...december)
  const expected = {
    opening: 0,
    salary: 50000,
    borrow: 3000,
    repay: 2000,
    debt: 1000,
    invest: 10000,
    budget: 25000,
    expense: 21000,
    left: 4000,
    cash: 20000,
    fixed: 8000,
    everyday: 13000,
    dailyLimit: 17000,
  }
  for (const [name, value] of Object.entries(expected)) assert.equal(data[name], paise(value), name)
  assert.equal(ratio(data.expense, data.budget), 84)
  assert.deepEqual(
    levels.map((_, level) => ratio(sum(expenses(data.rows).filter((row) => row.level === level)), data.expense)),
    [57.1, 28.6, 14.3]
  )
  assert.deepEqual(
    levels.map((_, level) => sum(expenses(data.rows).filter((row) => row.level === level))),
    [12000, 6000, 3000].map(paise)
  )
})

test('cash, budget and both days update on edits, including opening cash of the subsequent month', () => {
  const removed = changeEntry(incomes, iceCream, true)
  const before = summary(removed, ...december)
  assert.equal(before.left, paise(4150))
  assert.equal(before.cash, paise(20150))
  assert.equal(summary(removed, '2026-12-27', '2026-12-27').expense, paise(850))
  const moved = changeEntry(incomes, { ...iceCream, date: '2026-12-22', amount: paise(250) })
  assert.equal(moved.reviewed['2026-12-27'], undefined)
  assert.equal(moved.reviewed['2026-12-22'], undefined)
  assert.equal(summary(moved, '2026-12-22', '2026-12-22').expense, paise(250))
  assert.equal(summary(moved, '2027-01-01', '2027-01-31').opening, paise(19900))
  assert.equal(summary(moved, '2027-01-01', '2027-01-31').debt, paise(1000))
  assert.equal(summary(moved, '2027-01-01', '2027-01-31').left, paise(25000))
})

test('category and priority are independent, with stable total spending', () => {
  const db = changeEntry(incomes, { ...iceCream, level: 1 })
  const data = summary(db, ...december)
  assert.equal(data.expense, paise(21000))
  assert.deepEqual(
    levels.map((_, level) => sum(expenses(data.rows).filter((row) => row.level === level))),
    [12000, 6150, 2850].map(paise)
  )
  const dining = findMatches(data.rows, incomes, { cat: 'food', level: 2 })
  assert.equal(sum(dining), paise(1050))
})

test('effective salary changes leave past records intact, and duplicate salary is rejected', () => {
  const rates = upsert(incomes.rates, { since: '2027-01', salary: paise(55000), payday: 31 })
  assert.equal(effective(rates, '2026-12').salary, paise(50000))
  assert.equal(effective(rates, '2027-01').salary, paise(55000))
  assert.equal(dayOf('2028-02', 31), '2028-02-29')
  assert.equal(dayOf('2027-02', 31), '2027-02-28')
  assert.equal(summary({ ...incomes, rates }, '2027-01-01', '2027-01-31').salary, 0)
  assert.throws(
    () => changeEntry(incomes, { ...ofType(incomes.rows, 'salary')[0], id: 'duplicate' }),
    /already recorded/
  )
})

test('linked repayments validate chronology, remaining principal and loan integrity', () => {
  const loan = ofType(incomes.rows, 'borrow')[0]
  const repayment = {
    id: 'new',
    date: '2026-12-25',
    time: '13:30',
    note: '',
    amount: paise(550),
    type: 'repay',
    loan: loan.id,
  }
  const after = changeEntry(incomes, repayment)
  assert.equal(outstanding(after, loan), paise(450))
  assert.throws(() => changeEntry(after, { ...repayment, id: 'another', amount: paise(451) }), /exceed/)
  assert.throws(() => changeEntry(after, { ...repayment, date: loan.date, time: '00:00' }), /before/)
  assert.throws(() => changeEntry(after, loan, true), /Remove its repayments/)
  assert.throws(() => changeEntry(after, { ...loan, amount: paise(2000) }), /exceed/)
})

test('weeks compare the same weekdays and partial months clamp into shorter months', () => {
  const week = periods('Week', december[1], null, december[1])
  assert.deepEqual(
    [week.from, week.to, week.prevFrom, week.prevTo],
    ['2026-12-21', '2026-12-27', '2026-12-14', '2026-12-20']
  )
  assert.equal(summary(incomes, week.from, week.to).expense, paise(4300))
  assert.equal(summary(incomes, week.prevFrom, week.prevTo).expense, paise(2620))
  const partial = periods('Week', '2026-12-23', null, '2026-12-23')
  assert.deepEqual(
    [partial.from, partial.to, partial.prevFrom, partial.prevTo],
    ['2026-12-21', '2026-12-23', '2026-12-14', '2026-12-16']
  )
  assert.equal(periods('Month', '2028-03-30', null, '2028-03-30').prevTo, '2028-02-29')
})

test('IST rollover, missed reminders and snooze retain the intended day', () => {
  const db = fresh('2026-12-27')
  assert.equal(clock(Date.parse('2026-12-27T18:31:00Z')).slice(0, 10), '2026-12-28')
  assert.equal(dueReview(db, '2026-12-27T22:29', {}, 0), '')
  assert.equal(dueReview(db, '2026-12-27T22:30', {}, 0), '2026-12-27')
  assert.equal(dueReview(db, '2026-12-28T00:05', {}, 0), '2026-12-27')
  assert.equal(dueReview(db, '2026-12-28T00:05', { sent: ['2026-12-27'] }, 0), '')
  assert.equal(dueReview(db, '2026-12-28T00:05', { snooze: { until: 20, date: '2026-12-27' } }, 20), '2026-12-27')
})

test('decimal input, Indian grouping, unbudgeted and over-budget periods, and privacy', () => {
  assert.equal(parseAmount('550.29'), 55029)
  assert.equal(parseAmount('.05'), 5)
  assert.equal(parseAmount('12.345'), null)
  assert.equal(formatAmount(12500000, false), '₹1,25,000')
  assert.equal(formatAmount(-12500000, true), '••••')
  assert.equal(findMatches(incomes.rows, incomes, { q: '21000' }, true).length, 0)
  assert.equal(findMatches(incomes.rows, incomes, { q: '50000' }, false).length, 2)
  assert.equal(findMatches(incomes.rows, incomes, { q: '50000' }, true).length, 0)
  const empty = fresh(december[0])
  assert.equal(summary(empty, ...december).left, null)
  empty.plans = [{ since: '2026-12', budget: 0, fixed: 0 }]
  const over = summary(changeEntry(empty, iceCream), ...december)
  assert.equal(over.left, -paise(150))
  assert.equal(over.cash, -paise(150))
  assert.equal(over.dailyLimit, 0)
})

test('an amount has its commas while it is typed, and the cursor stays behind the same digit', () => {
  const cases = {
    '': '',
    5: '5',
    1500: '1,500',
    '1500.': '1,500.',
    150000.5: '1,50,000.5',
    1234567890: '1,23,45,67,890',
  }
  for (const [raw, shown] of Object.entries(cases)) assert.equal(grouped(raw), shown)
  assert.deepEqual([grouped('-250000'), grouped('.5'), grouped('abc')], ['-2,50,000', '.5', 'abc'])
  // One key after the other, as a phone tells it: only what the field says now.
  let raw = ''
  for (const key of '150000.75') {
    const text = grouped(raw) + key
    const typed = typeAmount(raw, text, caretIn(grouped(raw), text))
    raw = typed.raw
    assert.equal(typed.caret, grouped(raw).length)
  }
  assert.equal(raw, '150000.75')
  /** The cursor is at the sign | before and afterwards. */
  const edit = (before, after, forward) => {
    const [old, text] = [before.replaceAll('|', ''), after.replaceAll('|', '')]
    const plain = old.replaceAll(',', '')
    const typed = typeAmount(plain, text, after.indexOf('|'), forward)
    if (!forward && old !== text) assert.equal(caretIn(old, text), after.indexOf('|'), 'a phone finds it too')
    const shown = grouped(typed.raw)
    return shown.slice(0, typed.caret) + '|' + shown.slice(typed.caret)
  }
  assert.equal(edit('1|,500', '12|,500'), '12|,500')
  assert.equal(edit('1,|50,000', '1,2|50,000'), '12|,50,000')
  assert.equal(edit('12|,500', '1|,500'), '1|,500')
  // A comma is no digit of its own: deleting it takes the digit beside it along.
  assert.equal(edit('1,|500', '1|500'), '|500')
  assert.equal(edit('1|,500', '1|500', true), '1|00')
  assert.equal(edit('|1,500', '9|1,500'), '9|1,500')
  // What is pasted may have signs of its own.
  assert.deepEqual(typeAmount('', '₹ 2,50,000', 10), { raw: '250000', caret: 8 })
})
test('fixed bill reminders clamp to month-end and respect recorded fixed spending', () => {
  const db = fresh('2027-02-01')
  db.plans = [{ since: '2027-02', budget: paise(10000), fixed: paise(8000), fixedDay: 31 }]
  assert.equal(summary(db, '2027-02-01', '2027-02-27').fixedUnpaid, 0)
  assert.equal(summary(db, '2027-02-01', '2027-02-28').fixedUnpaid, paise(8000))
  const paid = changeEntry(db, {
    ...iceCream,
    date: '2027-02-28',
    amount: paise(8000),
    cat: 'house',
    fixed: true,
  })
  const statement = summary(paid, '2027-02-01', '2027-02-28')
  assert.equal(statement.fixedUnpaid, 0)
  assert.equal(statement.everyday, 0)
  assert.equal(statement.expense, paise(8000))
})
