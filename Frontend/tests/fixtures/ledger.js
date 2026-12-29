// A made-up person with two months of entries and three bills. Only tests use it, and no app can reach it.
// Both apps are tested with an exact copy of this file.
import { rule } from '../../src/domain/bills.js'
import { fresh } from '../../src/domain/model.js'

const pad = (n) => String(n).padStart(2, '0')
/** The day it is about. */
export const demoDate = '2026-12-27'
export function sample() {
  const db = fresh('2026-11-01')
  const push = (type, day, v, note, props = {}, time = '12:00') =>
    db.rows.push({
      id: 's' + db.rows.length,
      type,
      date: '2026-12-' + pad(day),
      time,
      amount: v * 100,
      note,
      ...props,
    })
  push('borrow', 6, 3000, 'Aarav', { due: '2026-12-30' })
  push('repay', 21, 2000, 'Partial repayment', { loan: 's0' })
  push('salary', 1, 50000, 'Monthly salary')
  push('invest', 3, 10000, 'Mutual fund SIP')
  function add(cat, level, list) {
    for (const [d, v, n, time] of list) push('expense', d, v, n, { cat, level, fixed: cat === 'house' }, time)
  }
  add('house', 0, [[2, 8000, 'December rent']])
  add('veg', 0, [
    [5, 1200, 'Weekly market'],
    [7, 650, 'Vegetables'],
    [27, 550, 'Vegetables', '08:10'],
  ])
  add('fruit', 0, [
    [21, 530, 'Fruit shop'],
    [24, 470, 'Local market'],
  ])
  add('fruit', 1, [
    [8, 360, 'Fruit box'],
    [15, 240, 'Cut fruit'],
  ])
  add('car', 0, [[1, 600, 'Metro recharge']])
  add('car', 1, [
    [2, 230, 'Auto ride'],
    [6, 250, 'Auto ride'],
    [11, 180, 'Auto ride'],
    [20, 960, 'Outstation bus'],
    [27, 180, 'Auto ride', '18:35'],
  ])
  add('car', 2, [
    [3, 440, 'Cab ride'],
    [25, 690, 'Airport cab'],
    [26, 670, 'Late-night cab'],
  ])
  add('food', 1, [
    [10, 630, 'Lunch out'],
    [12, 360, 'Dinner'],
    [13, 780, 'Sunday brunch'],
    [16, 800, 'Dinner out'],
    [17, 330, 'Cafe'],
    [18, 290, 'Lunch'],
    [23, 290, 'Breakfast'],
    [27, 120, 'Lunch', '13:10'],
  ])
  add('food', 2, [
    [7, 400, 'Takeaway'],
    [25, 650, 'Late dinner'],
    [27, 150, 'Ice cream', '21:15'],
  ])
  db.rates = [{ since: '2026-11', salary: 5000000, payday: 1 }]
  db.plans = [{ since: '2026-11', budget: 2500000, fixed: 800000 }]
  for (let i = 1; i <= 27; i++) if (i !== 22) db.reviewed['2026-12-' + pad(i)] = true
  // Prior month is fully allocated so the opening balance in the design is zero.
  const prior = [
    ['salary', 1, 50000, 'Monthly salary'],
    ['expense', 2, 8000, 'Rent', 'house', 0],
    ['expense', 6, 3200, 'Market', 'veg', 0],
    ['expense', 11, 1400, 'Metro', 'car', 0],
    ['expense', 13, 2500, 'Cafes', 'food', 1],
    ['expense', 16, 2400, 'Meals', 'food', 1],
    ['expense', 18, 1900, 'Cabs', 'car', 2],
    ['expense', 25, 400, 'Takeaway', 'food', 2],
    ['invest', 26, 30200, 'Fund transfer'],
  ]
  for (const [type, d, v, note, cat, level] of prior)
    db.rows.push({
      id: 'p' + d,
      type,
      date: '2026-11-' + pad(d),
      time: '09:00',
      amount: v * 100,
      note,
      cat,
      level,
      fixed: cat === 'house',
    })
  for (let d = 1; d <= 30; d++) db.reviewed['2026-11-' + pad(d)] = true
  return db
}

export const demoBills = () =>
  [
    ['Home Wi-Fi', 1, '2026-12-29', 1, 79900],
    ['Electricity', 0, '2027-01-05', 2, 120000],
    ['LPG cylinder', 2, '2027-01-14', 3, null],
  ].map(([name, template, start, interval, amount], i) => ({
    ...rule(template),
    id: 'example' + i,
    group: 'example' + i,
    name,
    start,
    interval,
    amount,
  }))

export const book = () => ({ ...sample(), bills: demoBills() })
