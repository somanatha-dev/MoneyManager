// Everything a report says about one stretch of time, as plain figures. Excel and PDF only draw what is here, so both
// always say the same, and the same as the page "Reports" in the apps.
const p = require('../assistant/parts')
const { share } = require('../assistant/habits')
const { cadence, unpaid } = require('../../../Frontend/src/domain/bills.js')
const { goalPlan, isReached } = require('../../../Frontend/src/domain/forecast.js')
const { spentByCategory } = require('../../../Frontend/src/domain/insights.js')
const {
  advance,
  byDate,
  datePart,
  dayOf,
  earlier,
  label,
  lastDay,
  levels,
  names,
  shift,
  sum,
  summary,
  twelve,
} = require('../../../Frontend/src/domain/model.js')

const { expenses, kept, total } = p
const fullDay = (date) => label(date, { day: 'numeric', month: 'short', year: 'numeric' })
const monthName = (month) => label(month, { month: 'long', year: 'numeric' })

/** Whether this is a year from the month in `start`, or as much of it as has gone. */
function isYear(start, from, to, today) {
  const end = lastDay(advance(start, 11))
  return from === start + '-01' && (to === end || (to === today && to < end))
}
const yearOf = (from) => Number(from.slice(0, 4))
/** What the report is about, in words that are still clear in ten years. */
function titleOf(from, to, today) {
  const [first, last] = [datePart(from), datePart(to)]
  const year = yearOf(from)
  const isStart = from.endsWith('-01')
  const isDone = to === lastDay(last)
  const soFar = !isDone && to === today
  if (isStart && first === last && (isDone || soFar)) return monthName(first) + (soFar ? ', so far' : '')
  const until = to === today ? ', so far' : ''
  if (isYear(year + '-04', from, to, today)) {
    const isOver = to === lastDay(advance(year + '-04', 11))
    return `Financial year ${year}–${String(year + 1).slice(2)}${isOver ? '' : until}`
  }
  if (isYear(year + '-01', from, to, today)) return year + (to === lastDay(year + '-12') ? '' : until)
  return from === to ? fullDay(from) : `${fullDay(from)} to ${fullDay(to)}`
}

/** The time before: the same months last year for a year, otherwise as many months or days. Nothing if the records began later. */
function before(db, from, to, today) {
  const count =
    (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 +
    Number(to.slice(5, 7)) -
    Number(from.slice(5, 7)) +
    1
  const isWhole = ['-01', '-04'].some((start) => isYear(yearOf(from) + start, from, to, today))
  const months = count > 1 && isWhole ? 12 : count
  const span = from.endsWith('-01')
    ? {
        from: advance(datePart(from), -months) + '-01',
        to:
          to === lastDay(datePart(to))
            ? lastDay(advance(datePart(to), -months))
            : dayOf(advance(datePart(to), -months), Number(to.slice(8))),
      }
    : {
        from: shift(from, -p.daysIn({ from, to })),
        to: shift(from, -1),
      }
  return span.from >= db.start ? { ...span, ...kept(db, span) } : null
}

function monthsOf(db, from, to) {
  const list = []
  for (let month = datePart(from); month <= datePart(to); month = advance(month, 1)) {
    const span = { from: month + '-01' > from ? month + '-01' : from, to: earlier(lastDay(month), to) }
    const { rows, earned, spent, saved, bills, everyday, invested } = kept(db, span)
    list.push({
      ...{ month, name: monthName(month), count: rows.length },
      ...{ earned, spent, kept: saved, bills, everyday, invested },
    })
  }
  return list
}
function categoriesOf(db, paid, spent, prior) {
  const old = prior ? expenses(prior.rows) : []
  const now = spentByCategory(db, paid)
  // What nothing was spent on this time, but some the time before.
  const gone = prior
    ? spentByCategory(db, old)
        .filter(({ id }) => !now.some((cat) => cat.id === id))
        .map((cat) => ({ ...cat, amount: 0 }))
    : []
  return [...now, ...gone].map((cat) => {
    const was = prior && total(old.filter((row) => row.cat === cat.id))
    return {
      ...{ name: cat.name, amount: cat.amount, share: share(cat.amount, spent) ?? 0 },
      count: paid.filter((row) => row.cat === cat.id).length,
      before: was,
      change: prior && cat.amount - was,
    }
  })
}
const status = { active: 'Active', paused: 'Paused', ended: 'Ended' }
/** Each bill once, however often its amount was changed. */
function billsOf(db, rows, today) {
  const next = unpaid(db, today)
  const newest = new Map()
  for (const b of db.bills) if (b.status === 'active' || !newest.has(b.group)) newest.set(b.group, b)
  return [...newest.values()]
    .map((b) => {
      const paid = rows.filter((row) => row.bill?.group === b.group)
      const due = next.find((item) => item.b.group === b.group)
      return {
        ...{ name: b.name, often: cadence(b.interval), amount: b.amount ?? null, varies: !!b.variable },
        ...{ status: status[b.status] ?? 'Ended', active: b.status === 'active' },
        ...{ paid: sum(paid), times: paid.length, due: due?.due ?? null },
      }
    })
    .filter((bill) => bill.active || bill.times)
    .sort((a, b) => b.active - a.active || b.paid - a.paid || (b.amount ?? 0) - (a.amount ?? 0))
}
/** Loans that were open at some time in between. What is left is counted on the last day. */
function loansOf(db, from, to) {
  return db.rows
    .filter((row) => row.type === 'borrow' && row.date <= to)
    .map((loan) => {
      const back = db.rows.filter((row) => row.type === 'repay' && row.loan === loan.id && row.date <= to)
      const repaid = sum(back)
      const last = back.reduce((day, row) => (row.date > day ? row.date : day), loan.date)
      return {
        ...{ from: loan.note || 'Somebody', date: loan.date, amount: loan.amount, repaid },
        ...{ left: loan.amount - repaid, due: loan.due || null, last },
      }
    })
    .filter((loan) => loan.left > 0 || loan.last >= from)
    .sort((a, b) => (b.left > 0) - (a.left > 0) || byDate(a.date, b.date))
}
const goalsOf = (db, today) =>
  (db.goals ?? []).map((goal) => ({
    ...{ name: goal.name, target: goal.target, saved: goal.saved ?? 0, monthly: goal.monthly ?? 0 },
    share: Math.min(100, share(goal.saved ?? 0, goal.target) ?? 0),
    reached: isReached(goal),
    finish: isReached(goal) ? null : (goalPlan(goal, today)?.finish ?? null),
  }))
function entriesOf(db, rows) {
  const cats = new Map(db.cats.map((cat) => [cat.id, cat.name]))
  const incoming = new Set(['salary', 'income', 'borrow'])
  // The oldest first, as in an account book.
  return [...rows].reverse().map((row) => ({
    ...{ date: row.date, time: row.time, type: names[row.type] },
    category: row.type === 'expense' ? (cats.get(row.cat) ?? '') : '',
    note: row.note ?? '',
    priority: row.type === 'expense' ? (levels[row.level] ?? '') : '',
    bill: !!row.fixed,
    ...{ incoming: incoming.has(row.type), amount: row.amount },
  }))
}

/** `name` is whose report it is, and `now` when it is made, as India's clock writes it. */
function makeReport(db, { from: asked, to, today, name, now }) {
  const from = asked < db.start ? db.start : asked
  const span = { from, to }
  const all = kept(db, span)
  const { cash, debt } = summary(db, from, to)
  const paid = expenses(all.rows)
  const prior = before(db, asked, to, today)
  return {
    name,
    title: titleOf(asked, to, today),
    /** The records can begin later than what was asked for. */
    days: from > to ? '' : `${fullDay(from)} to ${fullDay(to)}`,
    late: from > asked ? fullDay(db.start) : '',
    made: `${fullDay(now.slice(0, 10))}, ${twelve(now.slice(11, 16))}`,
    span: { from: asked, to },
    count: all.rows.length,
    key: {
      ...{ earned: all.earned, spent: all.spent, kept: all.saved, bills: all.bills, everyday: all.everyday },
      ...{ invested: all.invested, borrowed: all.borrowed, repaid: all.repaid, cash, debt },
      keptShare: all.saved >= 0 ? share(all.saved, all.earned) : null,
    },
    before: prior && {
      ...{ from: prior.from, to: prior.to, name: titleOf(prior.from, prior.to, today) },
      ...pick(prior),
    },
    months: from > to ? [] : monthsOf(db, from, to),
    categories: categoriesOf(db, paid, all.spent, prior),
    priorities: levels.map((level, i) => {
      const amount = total(paid.filter((row) => row.level === i))
      return { name: level, amount, share: share(amount, all.spent) ?? 0 }
    }),
    bills: billsOf(db, all.rows, today),
    loans: loansOf(db, from, to),
    goals: goalsOf(db, today),
    entries: entriesOf(db, all.rows),
  }
}
const pick = ({ earned, spent, saved, bills, everyday }) => ({ earned, spent, kept: saved, bills, everyday })

module.exports = { fullDay, makeReport, titleOf }
