// Looks ahead with what is already known: cash, bills, loans and goals. It adds nothing that was not recorded,
// and says what it leaves out.
import { nextPayday } from './allowance.js'
import { slot, unpaid } from './bills.js'
import { openLoans } from './insights.js'
import { advance, byDate, datePart, days, during, effective, expenses, shift, sum, summary } from './model.js'

/** What goals still need before the next salary: money already put aside, and this month's part if it is not in yet. */
function goalNeeds(db, today) {
  const open = (db.goals || []).filter((goal) => !goal.done)
  const month = datePart(today)
  const due = open.filter((goal) => goal.last !== month && goal.saved < goal.target)
  return {
    kept: open.reduce((total, goal) => total + goal.saved, 0),
    planned: due.reduce((total, goal) => total + Math.min(goal.monthly, goal.target - goal.saved), 0),
  }
}

/** What someone usually spends in a day, apart from bills. Null until there are two weeks to go by. */
function usualDay(db, today) {
  const from = [shift(today, -29), db.start].sort().at(-1)
  const length = 1 + (Date.parse(today) - Date.parse(from)) / 86400000
  if (length < 14) return null
  return Math.round(sum(expenses(during(db.rows, from, today)).filter((row) => !row.fixed)) / length)
}

/**
 * Cash from today to the day before payday, or to `until`. `gap` is the first day the known costs are more than
 * the cash there is. Everyday spending is only in `usual`, because nobody has recorded it yet.
 */
export function forecast(db, today, { cost = 0, until, saving } = {}) {
  const payday = nextPayday(db, today)
  const end = until || (payday && shift(payday, -1))
  if (!end) return null
  const { cash } = summary(db, datePart(today) + '-01', today)
  const bills = unpaid(db, today).filter((item) => item.due <= end)
  const loans = openLoans(db).filter((loan) => loan.due && loan.due <= end)
  const goals = goalNeeds(db, today)
  const planned = saving ?? goals.planned
  const known = bills.filter((item) => item.amount && !item.estimate)
  const guessed = bills.filter((item) => item.amount && item.estimate)
  const fixed = sum(known)
  const estimates = sum(guessed)
  const owed = loans.reduce((total, loan) => total + loan.rest, 0)
  const at = (date) => (date < today ? today : date)
  const steps = [
    ...[...known, ...guessed].map((item) => ({ date: at(item.due), name: item.b.name, amount: item.amount })),
    ...loans.map((loan) => ({ date: at(loan.due), name: loan.note, amount: loan.rest })),
  ].sort((a, b) => byDate(a.date, b.date))
  let rest = cash - cost
  let gap = rest < 0 ? { date: today, short: -rest, name: '' } : null
  for (const step of steps) {
    rest -= step.amount
    if (rest < 0 && !gap) gap = { date: step.date, short: -rest, name: step.name }
  }
  const length = Math.round((Date.parse(end) - Date.parse(today)) / 86400000)
  const usual = usualDay(db, today)
  return {
    ...{ payday, end, cash, cost, bills, fixed, estimates, loans, owed, kept: goals.kept, planned, gap },
    pending: bills.filter((item) => item.amount == null),
    left: cash - cost - fixed - estimates - owed - goals.kept - planned,
    days: length,
    usual: usual == null ? null : usual * Math.max(0, length),
  }
}

/** Whether a goal needs nothing more. */
export const isReached = (goal) => !!goal.done || goal.saved >= goal.target

/** How long a goal takes. There is no interest, and the last part can be smaller. */
export function goalPlan({ target, monthly, saved = 0, last }, today) {
  const rest = Math.max(0, target - saved)
  if (!monthly || !target) return null
  const count = Math.ceil(rest / monthly)
  const month = datePart(today)
  const first = last === month ? advance(month, 1) : month
  return {
    rest,
    count,
    final: rest % monthly || Math.min(rest, monthly),
    finish: count ? advance(first, count - 1) : month,
  }
}

/** Dates of one bill in a month, whatever its rhythm. */
function datesIn(b, month) {
  if (b.status !== 'active' || b.interval === null || !b.start) return []
  if (datePart(b.start) > month) return []
  const distance =
    (Number(month.slice(0, 4)) - Number(b.start.slice(0, 4))) * 12 +
    Number(month.slice(5)) -
    Number(b.start.slice(5, 7))
  if (b.interval ? distance % b.interval : distance) return []
  const day = slot(b, b.interval ? distance / b.interval : 0)
  return day && !b.changes[day]?.skip ? [day] : []
}
/** What is scheduled for a month, and what is still to come of it. */
function billsIn(db, month) {
  const due = db.bills.flatMap((b) =>
    datesIn(b, month).map((date) => ({ b, date, amount: b.changes[date]?.amount ?? b.amount }))
  )
  return {
    due,
    total: due.reduce((total, item) => total + (item.amount || 0), 0),
    pending: due.filter((item) => !item.amount),
  }
}
/** What all active bills cost in an average month. */
export function monthlyBills(db) {
  const active = db.bills.filter((b) => b.status === 'active')
  const regular = active
    .filter((b) => b.interval && b.amount)
    .map((b) => ({ b, monthly: Math.round(b.amount / b.interval) }))
  return {
    regular: regular.sort((a, b) => b.monthly - a.monthly),
    total: regular.reduce((total, item) => total + item.monthly, 0),
    unknown: active.filter((b) => !b.amount || b.interval === null),
  }
}

/** Current and proposed values for next month's limit. Only the reserve is suggested, from the bills due then. */
export function budgetPlan(db, today) {
  const month = advance(datePart(today), 1)
  const now = effective(db.plans, datePart(today))
  const next = effective(db.plans, month)
  const { salary = null } = effective(db.rates, month)
  const bills = billsIn(db, month)
  const goals = (db.goals || []).filter((goal) => !goal.done && goal.saved < goal.target)
  return {
    month,
    current: { budget: now.budget ?? null, fixed: now.fixed ?? 0 },
    budget: next.budget ?? null,
    fixed: Math.max(next.fixed ?? 0, bills.total),
    salary,
    bills,
    saving: goals.reduce((total, goal) => total + goal.monthly, 0),
    usual: usualDay(db, today),
    length: days(month),
  }
}
