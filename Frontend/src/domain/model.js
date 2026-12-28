// Money is stored as integer paise. Dates are ISO calendar dates in India.
export const levels = ['Necessary', 'Moderate', 'Unnecessary']
export const names = {
  expense: 'Expense',
  income: 'Other income',
  salary: 'Salary',
  invest: 'Investment transfer',
  borrow: 'Borrowing',
  repay: 'Repayment',
}
export const pad = (n) => String(n).padStart(2, '0')
export const uid = () =>
  globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2)
export const clock = (time = Date.now()) => new Date(time + 19800000).toISOString()
export const datePart = (date) => date.slice(0, 7)
export function shift(day, by) {
  const d = new Date(day + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + by)
  return d.toISOString().slice(0, 10)
}
export const advance = (m, n) => {
  const d = new Date(m + '-01T00:00:00Z')
  d.setUTCMonth(d.getUTCMonth() + n)
  return d.toISOString().slice(0, 7)
}
export const lastDay = (m) => shift(advance(m, 1) + '-01', -1)
export const days = (m) => Number(lastDay(m).slice(-2))
export const dayOf = (m, n) => m + '-' + pad(Math.min(n, days(m)))
export const earlier = (x, y) => (x < y ? x : y)
export const weekStart = (d) => shift(d, -(new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7)
export const label = (date, opts = { day: 'numeric', month: 'short' }) =>
  new Date((date.length === 7 ? date + '-01' : date) + 'T00:00:00Z').toLocaleDateString('en-GB', {
    ...opts,
    timeZone: 'UTC',
  })
export const monthName = (m) => label(m, { month: 'long', year: 'numeric' })
export function twelve(time) {
  const [h, m] = time.split(':')
  return (+h % 12 || 12) + ':' + m + (h >= 12 ? ' pm' : ' am')
}
export const toInput = (amount) => (amount == null ? '' : String(amount / 100))
export function parseAmount(raw) {
  if (!/^(?:\d{1,10}(?:\.\d{0,2})?|\.\d{1,2})$/.test(String(raw))) return null
  const [i, f = ''] = String(raw).split('.')
  return Number(i) * 100 + Number(f.padEnd(2, '0'))
}
export function money(a) {
  return (
    (a < 0 ? '−' : '') +
    '₹' +
    (Math.abs(a) / 100).toLocaleString('en-IN', {
      minimumFractionDigits: a % 100 ? 2 : 0,
      maximumFractionDigits: 2,
    })
  )
}
export const sum = (rows) => rows.reduce((s, t) => s + t.amount, 0)
export const ofType = (rows, type) => rows.filter((t) => t.type === type)
export const expenses = (rows) => ofType(rows, 'expense')
export const inbound = (t) => ['salary', 'income', 'borrow'].includes(t.type)
export const net = (rows) => rows.reduce((s, t) => s + (inbound(t) ? 1 : -1) * t.amount, 0)
export const newest = (a, b) => (b.date + b.time).localeCompare(a.date + a.time)
export const during = (rows, from, to) => rows.filter((t) => t.date >= from && t.date <= to).sort(newest)
export const effective = (series, month) =>
  series.filter((p) => p.since <= month).sort((a, b) => b.since.localeCompare(a.since))[0] || {}
export const upsert = (series, p) => [...series.filter((item) => item.since !== p.since), p]
export const ratio = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0)
export function summary(db, from, to) {
  const rows = during(db.rows, from, to),
    before = db.rows.filter((t) => t.date < from)
  const opening = (to >= db.start ? db.opening : 0) + net(before)
  const values = Object.fromEntries(Object.keys(names).map((k) => [k, sum(ofType(rows, k))]))
  const debt = (rows) => sum(ofType(rows, 'borrow')) - sum(ofType(rows, 'repay'))
  const plan = effective(db.plans, datePart(from))
  const fixed = sum(expenses(rows).filter((t) => t.fixed))
  const everyday = values.expense - fixed
  const fixedDue = plan.fixedDay ? dayOf(datePart(from), plan.fixedDay) : ''
  const fixedUnpaid = fixedDue && to >= fixedDue ? Math.max(0, (plan.fixed || 0) - fixed) : 0
  return {
    ...values,
    rows,
    opening,
    cash: opening + net(rows),
    debt: debt(before) + debt(rows),
    fixed,
    everyday,
    reserved: plan.fixed || 0,
    fixedDue,
    fixedUnpaid,
    fixedOver: plan.fixed == null ? 0 : Math.max(0, fixed - plan.fixed),
    budget: plan.budget,
    left: plan.budget == null ? null : plan.budget - values.expense,
    dailyLimit: plan.budget == null ? null : Math.max(0, plan.budget - (plan.fixed || 0)),
  }
}
export function validate(rows) {
  const salaries = new Set()
  const loans = new Map(ofType(rows, 'borrow').map((t) => [t.id, { ...t }]))
  for (const t of rows) {
    if (!Number.isSafeInteger(t.amount) || t.amount <= 0)
      return 'Enter a positive amount with up to two decimal places.'
    if (t.type === 'salary') {
      const m = datePart(t.date)
      if (salaries.has(m))
        return 'Salary already recorded this month. Edit that entry or choose Other income.'
      salaries.add(m)
    }
    if (t.type === 'borrow' && t.due && t.due < t.date)
      return 'The due date cannot come before borrowing.'
    if (t.type === 'repay') {
      const loan = loans.get(t.loan)
      if (!loan) return 'Choose a loan. Remove its repayments before deleting the borrowing.'
      if (loan.date + loan.time > t.date + t.time) return 'Repayment cannot come before borrowing.'
      loan.amount -= t.amount
      if (loan.amount < 0) return 'Repayments cannot exceed the amount borrowed.'
    }
  }
  return ''
}
export function changeEntry(db, record, remove = false) {
  if (!remove && record.type === 'salary' && datePart(record.date) === db.included)
    throw Error('This salary is included in opening cash. Change that in Plan before adding it.')
  const old = db.rows.find((t) => t.id === record.id)
  if (!remove && old?.bill) record = { ...record, bill: old.bill, fixed: true }
  if (
    !remove &&
    record.bill &&
    (record.type !== 'expense' ||
      !record.fixed ||
      db.rows.some((r) => r.id !== record.id && r.bill?.key === record.bill.key))
  )
    throw Error('This payment is already linked.')
  const rows = db.rows.filter((t) => t.id !== record.id)
  if (!remove) rows.push(record)
  const error = validate(rows)
  if (error) throw new Error(error)
  const reviewed = { ...db.reviewed }
  if (old) delete reviewed[old.date]
  delete reviewed[record.date]
  return { ...db, start: !remove && record.date < db.start ? record.date : db.start, rows, reviewed }
}
export function outstanding(db, loan, except) {
  return (
    loan.amount - sum(db.rows.filter((r) => r.type === 'repay' && r.loan === loan.id && r.id !== except))
  )
}
export function periods(kind, anchor, custom, today) {
  const m = datePart(anchor)
  let from, to, prevFrom, prevTo
  if (kind === 'Custom') {
    ;[from, to] = custom
  } else if (kind === 'Day') {
    from = anchor
    to = anchor
  } else if (kind === 'Week') {
    from = weekStart(anchor)
    to = earlier(shift(from, 6), today)
    prevFrom = shift(from, -7)
    prevTo = shift(to, -7)
  } else if (kind === 'Year') {
    from = m.slice(0, 4) + '-01-01'
    to = earlier(m.slice(0, 4) + '-12-31', today)
    prevFrom = advance(datePart(from), -12) + '-01'
    prevTo = dayOf(advance(datePart(to), -12), Number(to.slice(-2)))
  } else {
    from = m + '-01'
    to = earlier(lastDay(m), today)
    prevFrom = advance(m, -1) + '-01'
    prevTo = to === lastDay(m) ? lastDay(advance(m, -1)) : dayOf(advance(m, -1), +to.slice(-2))
  }
  const length = 1 + (Date.parse(to) - Date.parse(from)) / 86400000
  return {
    from,
    to,
    prevFrom: prevFrom || shift(from, -length),
    prevTo: prevTo || shift(from, -1),
    length,
  }
}
export function fresh(start) {
  return {
    start,
    opening: 0,
    rows: [],
    rates: [],
    plans: [],
    reviewed: {},
    reminder: '22:30',
    enabled: true,
    cats: [
      ['veg', 'Vegetables', 0],
      ['fruit', 'Fruit', 0],
      ['food', 'Dining', 1],
      ['car', 'Transport', 1],
      ['house', 'Rent', 0],
    ].map(([id, name, level]) => ({ id, name, level, fixed: id === 'house' })),
  }
}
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
    for (const [d, v, n, time] of list)
      push('expense', d, v, n, { cat, level, fixed: cat === 'house' }, time)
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

export const mask = '••••'
export function formatAmount(amount, hidden, positive = false) {
  return hidden ? mask : (positive && amount > 0 ? '+' : '') + money(amount)
}

export function findMatches(rows, db, filters = {}, hidden = false) {
  const { q = '', type = '', cat = '', level = '', from = '', to = '' } = filters
  const query = q.trim().toLowerCase().replaceAll(',', '')
  return rows
    .filter((row) => {
      if (
        (filters.bill && row.bill?.group !== filters.bill) ||
        (type && row.type !== type) ||
        (cat && row.cat !== cat) ||
        (level !== '' && String(row.level) !== String(level)) ||
        (from && row.date < from) ||
        (to && row.date > to)
      )
        return false
      const category = db.cats.find((item) => item.id === row.cat)
      const searchable = [
        row.bill?.name,
        row.note,
        category?.name,
        names[row.type],
        row.date,
        levels[row.level],
      ]
      if (!hidden) searchable.push(row.amount / 100, money(row.amount))
      return searchable.join(' ').toLowerCase().replaceAll(',', '').includes(query)
    })
    .sort(newest)
}

export function unreviewedDates(db, from, to) {
  const start = from > db.start ? from : db.start
  const dates = []
  for (let date = start; date <= to; date = shift(date, 1)) {
    if (!db.reviewed[date]) dates.push(date)
  }
  return dates
}

export function dueReview(db, now, state, timestamp) {
  if (!db.enabled) return ''
  const today = now.slice(0, 10)
  if (state.snooze?.date && !db.reviewed[state.snooze.date]) {
    return timestamp >= state.snooze.until ? state.snooze.date : ''
  }
  const target = now.slice(11, 16) >= db.reminder ? today : shift(today, -1)
  return target >= db.start && !db.reviewed[target] && !(state.sent || []).includes(target) ? target : ''
}
