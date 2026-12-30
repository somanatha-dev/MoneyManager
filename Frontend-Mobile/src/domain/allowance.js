import {
  dayOf,
  advance,
  datePart,
  days,
  effective,
  firstDay,
  inbound,
  label,
  lastDay,
  ofType,
  outstanding,
  shift,
  sum,
  summary,
} from './model.js'
import { unpaid } from './bills.js'

const evening = '21:00'
/** Whole rupees a day. */
const perDay = (amount, count) => Math.max(0, Math.floor(amount / count / 100) * 100)
/** How many days there are from one date to another, with both of them. */
const span = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1

export function nextPayday(db, today) {
  const month = datePart(today)
  const payday = effective(db.rates, month).payday
  if (!payday) return ''
  const own = dayOf(month, payday)
  return own > today ? own : dayOf(advance(month, 1), payday)
}

/** For this many days after payday a salary that nobody has recorded counts as on its way. */
const onItsWay = 7
/**
 * Whether the salary of a month should be there by now, and is not. One from before somebody started is not asked for,
 * unless it was only a few days earlier: then it may still come.
 */
export function salaryIsDue(db, month, today) {
  const { salary, payday } = effective(db.rates, month)
  if (!salary || !payday || db.included === month) return false
  const day = dayOf(month, payday)
  if (day > today || (day < db.start && today >= shift(day, onItsWay))) return false
  return !db.rows.some((row) => row.type === 'salary' && datePart(row.date) === month)
}

// Today stops counting once it is marked complete, or in the evening.
export const dayIsOver = (db, today, time) => !!db.reviewed[today] || time >= evening

/**
 * What there really is until the next salary: cash, without what bills, loans and goals already need. Nothing if nobody
 * has said how much money there is, because then a missing figure would look like an empty pocket.
 */
function moneyUntilPayday(db, today, from) {
  if (!db.opening && !db.included && !db.rows.some(inbound)) return null
  const month = datePart(today)
  const payday = nextPayday(db, today)
  const { payday: payDate } = effective(db.rates, month)
  const late = salaryIsDue(db, month, today) && today < shift(dayOf(month, payDate), onItsWay)
  // A salary that is on its way can come any day, so what is left does not have to last for another month.
  const until = late ? from : payday ? shift(payday, -1) : lastDay(month)
  // Tomorrow is payday, and today is over already.
  if (from > until) return null
  const { cash } = summary(db, month + '-01', today)
  const bills = sum(unpaid(db, today).filter((item) => item.amount && item.due <= until))
  const loans = ofType(db.rows, 'borrow')
    .filter((loan) => loan.due && loan.due <= until)
    .reduce((total, loan) => total + outstanding(db, loan), 0)
  const goals = (db.goals || []).filter((goal) => !goal.done).reduce((total, goal) => total + goal.saved, 0)
  const free = Math.max(0, cash - bills - loans - goals)
  const left = span(from, until)
  return { cash, bills, loans, goals, free, until, left, late, daily: perDay(free, left) }
}

/**
 * What can be spent each day. Two things decide it, and the smaller one counts: what is left of the monthly limit, and the
 * money there is until the next salary (`money`). The limit belongs to the calendar month, so its last day is always the
 * end of that month. In the month somebody starts, the days before do not count: nobody knows what was spent then.
 */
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
  const everyday = Math.max(0, data.budget - data.fixed - kept)
  const before = Math.round((everyday * (firstDay(db, month) - 1)) / days(month))
  const free = data.budget - before - data.expense - kept
  const from = over && today < last ? shift(today, 1) : today
  const left = span(from, last)
  const byLimit = perDay(free, left)
  const money = moneyUntilPayday(db, today, from)
  const isShort = !!money && money.daily < byLimit
  const payday = nextPayday(db, today)
  return {
    budget: data.budget,
    spent: data.expense,
    before,
    kept,
    bills,
    pending: bills.length - priced.length,
    free,
    from,
    last,
    left,
    byLimit,
    money,
    /** The money decides, not the limit. */
    isShort,
    daily: isShort ? money.daily : byLimit,
    payday,
    untilPayday: payday === shift(last, 1),
    lastDayOnly: left === 1 && from === last,
  }
}

/** What follows the daily amount, such as "a day until payday". */
export function untilText({ isShort, money, last, untilPayday, lastDayOnly }) {
  if (!isShort) return lastDayOnly ? 'on the last day' : 'a day until ' + (untilPayday ? 'payday' : label(last))
  if (money.late) return 'until your salary comes'
  const end = money.until === last && !untilPayday ? label(last) : 'payday'
  return (money.left === 1 ? 'until ' : 'a day until ') + end
}
