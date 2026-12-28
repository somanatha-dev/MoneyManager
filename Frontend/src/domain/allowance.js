import { dayOf, advance, datePart, days, effective, lastDay, shift, sum, summary } from './model.js'
import { unpaid } from './bills.js'

const evening = '21:00'

export function nextPayday(db, today) {
  const month = datePart(today)
  const payday = effective(db.rates, month).payday
  if (!payday) return ''
  const own = dayOf(month, payday)
  return own > today ? own : dayOf(advance(month, 1), payday)
}

// Today stops counting once it is marked complete, or in the evening.
export const dayIsOver = (db, today, time) => !!db.reviewed[today] || time >= evening

// What is left of the monthly limit after money kept for bills, shared over the days that remain.
// The limit belongs to the calendar month, so the last day is always the end of that month.
export function allowance(db, today, over = false) {
  const month = datePart(today)
  const data = summary(db, month + '-01', today)
  if (data.budget == null) return null
  const last = lastDay(month)
  const bills = unpaid(db, today).filter((item) => item.due <= last)
  const priced = bills.filter((item) => item.amount)
  // Unspent bill reserve already covers scheduled bills until they cost more than it holds.
  const reserve = Math.max(0, data.reserved - data.fixed)
  const kept = Math.max(reserve, sum(priced))
  const free = data.budget - data.expense - kept
  const from = over && today < last ? shift(today, 1) : today
  const left = days(month) - Number(from.slice(-2)) + 1
  const payday = nextPayday(db, today)
  return {
    budget: data.budget,
    spent: data.expense,
    kept,
    bills,
    pending: bills.length - priced.length,
    free,
    from,
    last,
    left,
    daily: Math.max(0, Math.floor(free / left / 100) * 100),
    payday,
    untilPayday: payday === shift(last, 1),
    lastDayOnly: left === 1 && from === last,
  }
}
