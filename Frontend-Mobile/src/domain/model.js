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
/** The first day of a month that counts: the 1st, or the day somebody started in it. */
export const firstDay = (db, month) => (datePart(db.start) === month ? Number(db.start.slice(-2)) : 1)
/** What an even pace would have spent by a day of the month, in the days that count. */
export const evenPace = (db, month, day, limit) =>
  Math.round((limit * Math.max(0, day - firstDay(db, month) + 1)) / days(month))
export const weekStart = (d) => shift(d, -(new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7)

// Dates and amounts are written out here instead of asking the system. A page has hundreds of them, and a phone
// takes far longer to set up its own formats than to draw the page.
const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const months = [
  ...['January', 'February', 'March', 'April', 'May', 'June'],
  ...['July', 'August', 'September', 'October', 'November', 'December'],
]
const shortMonth = (name) => (name === 'September' ? 'Sept' : name.slice(0, 3))
/** A date or month in words, such as "Sun 27 Dec". `opts` names its parts the way the system does. */
export function label(date, { weekday, day, month, year } = { day: 'numeric', month: 'short' }) {
  const [y, m, d = 1] = date.split('-').map(Number)
  const name = weekday && weekdays[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]
  const parts = [
    name && (weekday === 'long' ? name : name.slice(0, 3)) + (day && year ? ',' : ''),
    day && d,
    month && (month === 'long' ? months[m - 1] : shortMonth(months[m - 1])),
    year && y,
  ]
  return parts.filter(Boolean).join(' ')
}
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
/** Digits the way India groups them: 12,34,567. It also takes a number that is still being typed, such as "1500.". */
export function grouped(raw) {
  const [, sign, digits, rest] = /^(-?)(\d*)(.*)$/s.exec(raw)
  if (digits.length < 4) return raw
  return sign + digits.slice(0, -3).replace(/\B(?=(\d\d)+$)/g, ',') + ',' + digits.slice(-3) + rest
}
/** Rupees: ₹12,34,567. Paise only show when there are any. */
export function money(a) {
  const paise = Math.round(Math.abs(a))
  const rupees = grouped(String(Math.floor(paise / 100)))
  return (a < 0 ? '−' : '') + '₹' + rupees + (a % 100 ? '.' + pad(paise % 100) : '')
}
/** Where the cursor is after typing, for a field that does not say so. What stands behind it is the same as before. */
export function caretIn(shown, text) {
  if (text.startsWith(shown) || shown.startsWith(text)) return text.length
  let same = 0
  while (same < Math.min(shown.length, text.length) && shown.at(-1 - same) === text.at(-1 - same)) same++
  return text.length - same
}
/**
 * Somebody types in a field that shows its number with commas. `before` is the number without them, `text` what the field
 * says now, and `caret` where the cursor is. It gives the new number, and where the cursor belongs once the commas are put
 * in again: behind the same digit. With `forward` the key for deleting to the right was used.
 */
export function typeAmount(before, text, caret, forward = false) {
  const plain = (part) => part.replace(/[,\s₹]/g, '')
  let raw = plain(text)
  let digits = plain(text.slice(0, caret)).length
  // Only a comma was deleted. What is meant is the digit beside it.
  if (raw === before && text.length < grouped(before).length) {
    if (!forward) digits = Math.max(0, digits - 1)
    raw = raw.slice(0, digits) + raw.slice(digits + 1)
  }
  const shown = grouped(raw)
  let place = 0
  for (let passed = 0; passed < digits && place < shown.length; place++) if (shown[place] !== ',') passed++
  return { raw, caret: place }
}
export const sum = (rows) => rows.reduce((s, t) => s + t.amount, 0)
export const ofType = (rows, type) => rows.filter((t) => t.type === type)
export const expenses = (rows) => ofType(rows, 'expense')
export const inbound = (t) => ['salary', 'income', 'borrow'].includes(t.type)
const net = (rows) => rows.reduce((s, t) => s + (inbound(t) ? 1 : -1) * t.amount, 0)
/** The order of two dates. Written this way they sort as plain text, which is much faster than by a language. */
export const byDate = (a, b) => (a < b ? -1 : a > b ? 1 : 0)
export const newest = (a, b) => byDate(b.date, a.date) || byDate(b.time, a.time)
export const during = (rows, from, to) => rows.filter((t) => t.date >= from && t.date <= to).sort(newest)
export const effective = (series, month) =>
  series.filter((p) => p.since <= month).sort((a, b) => byDate(b.since, a.since))[0] || {}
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
      if (salaries.has(m)) return 'Salary already recorded this month. Edit that entry or choose Other income.'
      salaries.add(m)
    }
    if (t.type === 'borrow' && t.due && t.due < t.date) return 'The due date cannot come before borrowing.'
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
  return loan.amount - sum(db.rows.filter((r) => r.type === 'repay' && r.loan === loan.id && r.id !== except))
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

export const mask = '••••'
export function formatAmount(amount, hidden, positive = false) {
  return hidden ? mask : (positive && amount > 0 ? '+' : '') + money(amount)
}

// What a search looks through, for each entry. It stays right until the entry or the categories change.
const searched = new WeakMap()
function searchable(row, cats) {
  const known = searched.get(row)
  if (known?.cats === cats) return known
  const category = cats.find((item) => item.id === row.cat)
  const plain = (parts) => parts.join(' ').toLowerCase().replaceAll(',', '')
  const text = plain([row.bill?.name, row.note, category?.name, names[row.type], row.date, levels[row.level]])
  const made = { cats, text, all: text + plain(['', row.amount / 100, money(row.amount)]) }
  searched.set(row, made)
  return made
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
        (filters.cats && !filters.cats.includes(row.cat)) ||
        (filters.fixed != null && !!row.fixed !== filters.fixed) ||
        (filters.over != null && row.amount <= filters.over) ||
        (filters.atLeast != null && row.amount < filters.atLeast) ||
        (filters.under != null && row.amount >= filters.under) ||
        (filters.atMost != null && row.amount > filters.atMost) ||
        (from && row.date < from) ||
        (to && row.date > to)
      )
        return false
      if (!query) return true
      const { text, all } = searchable(row, db.cats)
      return (hidden ? text : all).includes(query)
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
