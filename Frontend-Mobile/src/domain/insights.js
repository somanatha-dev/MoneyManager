import { byDate, datePart, days, during, earlier, expenses, label, lastDay, ofType, outstanding, periods, sum, unreviewedDates } from './model.js'

export const spentByCategory = (db, rows) =>
  db.cats
    .map((cat) => ({ ...cat, amount: sum(rows.filter((row) => row.cat === cat.id)) }))
    .filter((cat) => cat.amount)
    .sort((a, b) => b.amount - a.amount)

// The category that takes most of the unnecessary spending.
export function topLeak(db, rows) {
  const avoidable = expenses(rows).filter((row) => row.level === 2)
  const [top] = spentByCategory(db, avoidable)
  return top && { cat: top, amount: top.amount, total: sum(avoidable) }
}

// Everyday spending for each day so far. Bills are left out because they are planned.
export function dailyTotals(rows, month, to) {
  const totals = Array(Number(earlier(to, lastDay(month)).slice(-2))).fill(0)
  for (const row of expenses(rows)) {
    const day = Number(row.date.slice(-2))
    if (!row.fixed && datePart(row.date) === month && day <= totals.length) totals[day - 1] += row.amount
  }
  return totals
}

export const planPerDay = (data, month) => (data.dailyLimit > 0 ? data.dailyLimit / days(month) : 0)

export function weekSoFar(db, date, today) {
  const { from, to, prevFrom, prevTo } = periods('Week', date, [], today)
  const everyday = (a, b) => expenses(during(db.rows, a, b)).filter((row) => !row.fixed)
  return { from, to, rows: everyday(from, to), before: sum(everyday(prevFrom, prevTo)) }
}

// Loans with money still owed, soonest due date first.
export const openLoans = (db) =>
  ofType(db.rows, 'borrow')
    .map((loan) => ({ ...loan, rest: outstanding(db, loan) }))
    .filter((loan) => loan.rest > 0)
    .sort((a, b) => byDate(a.due || '9999', b.due || '9999'))

// Things worth fixing first. Each one names the dialog that settles it.
export function notices({ db, data, month, today, salaryDue, fmt }) {
  const cutoff = earlier(today, lastDay(month))
  const pending = unreviewedDates(db, month + '-01', cutoff).filter((day) => day !== today)
  const recorded = pending.filter((day) => db.rows.some((row) => row.date === day))
  const late = ofType(db.rows, 'borrow').find(
    (row) =>
      row.due &&
      row.due < cutoff &&
      row.amount > sum(db.rows.filter((item) => item.loan === row.id && item.date <= cutoff))
  )
  return [
    salaryDue && {
      title: 'Did your salary arrive?',
      text: 'Record it once the money is in.',
      open: ['entry', { type: 'salary', date: cutoff }],
    },
    late && {
      title: 'Loan payment is late',
      text: `${late.note}, due ${label(late.due)}`,
      open: ['loan', { id: late.id }],
    },
    data.cash < Math.max(0, data.left ?? 0) && {
      title: 'You have less than your limit',
      text: `So your ${fmt(data.cash)} in cash decides what you can spend.`,
      open: ['cash'],
    },
    data.fixedUnpaid > 0 && {
      title: cutoff > data.fixedDue ? 'Some bills may be late' : 'Bills are due today',
      text: `${fmt(data.fixedUnpaid)} set aside is not recorded yet.`,
      open: ['budgetDetail'],
    },
    data.fixedOver > 0 && {
      title: 'Bills cost more than you set aside',
      text: `${fmt(data.fixedOver)} above the plan.`,
      open: ['budgetDetail'],
    },
    recorded.length > 0 && {
      title: `${recorded.length} ${recorded.length === 1 ? 'day' : 'days'} to check`,
      text: `Start with ${label(recorded[0])}`,
      open: ['review', { date: recorded[0] }],
      quiet: true,
    },
  ].filter(Boolean)
}
