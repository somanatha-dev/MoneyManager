import { advance, datePart, days, earlier, expenses, lastDay, shift, sum } from './model.js'

// Series use integer paise. Index zero is the origin before any purchases.
export function everydaySeries(rows, count) {
  const totals = Array(count + 1).fill(0)
  for (const row of expenses(rows)) {
    const day = Number(row.date.slice(-2))
    if (!row.fixed && day <= count) totals[day] += row.amount
  }
  for (let i = 1; i <= count; i++) totals[i] += totals[i - 1]
  return totals
}

export function plannedBy(limit, day) {
  return limit == null ? null : Math.round((limit * Number(day.slice(-2))) / days(datePart(day)))
}

// Partial weeks retain calendar positions. Future slots carry no value.
export function spendingGroups(period, kind, rows, reviewed) {
  const { from, to, length } = period
  const stride = kind === 'Week' ? 1 : Math.ceil(length / 12)
  const yearly = kind === 'Year'
  const count = yearly ? Number(to.slice(5, 7)) : kind === 'Week' ? 7 : Math.ceil(length / stride)
  const purchases = expenses(rows)
  return Array.from({ length: count }, (_, i) => {
    const a = yearly ? advance(datePart(from), i) + '-01' : shift(from, i * stride)
    const b = yearly
      ? earlier(lastDay(datePart(a)), to)
      : shift(from, Math.min(length, (i + 1) * stride) - 1)
    if (a > to) return { a, b: a, future: true, amount: null, rows: [] }
    const entries = purchases.filter((r) => r.date >= a && r.date <= b)
    return { a, b, amount: sum(entries), rows: entries, checked: a === b && !!reviewed[a] }
  })
}
