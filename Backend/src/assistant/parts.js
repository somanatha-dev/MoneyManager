// Small pieces that every kind of answer uses.
const { evidence, rupees, say, plain } = require('../../../Frontend/src/domain/evidence.js')
const { nameSpan, periodBefore, sameLength, daysIn } = require('../../../Frontend/src/domain/language.js')
const {
  datePart,
  during,
  earlier,
  expenses,
  label,
  lastDay,
  sum,
  unreviewedDates,
} = require('../../../Frontend/src/domain/model.js')
const { thisMonth, clean } = require('./understand')

const count = (n, one, many = one + 's') => (n === 1 ? '1 ' + one : n + ' ' + many)
const fullDay = (date) => label(date, { day: 'numeric', month: 'short', year: 'numeric' })
const list = (names) =>
  names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' and ' + names.at(-1)
const total = (rows) => sum(rows)

/** The period of a question, as far as it has gone. Without one it is this month. */
function spanOf(scope, today) {
  const period = scope.from
    ? { from: scope.from, to: scope.to, unit: scope.unit || 'custom', period: scope.period }
    : thisMonth(today)
  const to = earlier(period.to, today)
  return {
    ...period,
    to,
    ahead: period.from > today,
    name: period.period || nameSpan(period.from, to, today),
  }
}
/** "in December" or "from 1 to 15 Dec", as it reads in a sentence. */
const inside = (span) =>
  span.unit === 'month' || span.unit === 'year'
    ? 'in ' + span.name
    : span.from === span.to
      ? 'on ' + span.name
      : 'from ' + span.name

const limitKeys = ['level', 'over', 'atLeast', 'under', 'atMost', 'text', 'fixed']
/** Exactly the entries a question means, as the filter the app opens them with. */
function filterOf(scope, span, types = ['expense']) {
  const limits = Object.fromEntries(limitKeys.map((key) => [key, scope[key]]))
  return clean({ from: span.from, to: span.to, types, cats: scope.cats, ids: scope.ids, ...limits })
}
const rowsOf = (filter, rows) => ({ filter, count: rows.length, total: total(rows) })

/** What was asked about, in words: "Dining", "necessary spending", "swiggy". */
function subjectOf({ name, text, level, fixed }) {
  if (name) return name
  if (text) return `“${text}”`
  if (level != null) return ['necessary', 'moderate', 'unnecessary'][level] + ' spending'
  return fixed ? 'bills' : fixed === false ? 'everyday spending' : ''
}

/** What to know about the records behind an answer: where they start, and days nobody has checked. */
function basis(db, span, today, rows, both = false) {
  const from = span.from < db.start ? db.start : span.from
  const unchecked =
    from <= span.to ? unreviewedDates(db, from, earlier(span.to, today)).filter((day) => day !== today) : []
  const time = nameSpan(span.from, span.to, today)
  const what = count(rows.length, 'entry', 'entries')
  return say`${both ? `From ${what} in both periods` : rows.length ? `From ${what}, ${time}` : `Looked at ${time}`}.${
    span.from < db.start && span.to >= db.start ? ` Your records start on ${fullDay(db.start)}.` : ''
  }${unchecked.length ? ` ${count(unchecked.length, 'day')} in this time ${unchecked.length === 1 ? 'has' : 'have'} not been checked.` : ''}`
}

/** Entries of one kind in a stretch of time. */
const pick = (db, filter) => evidence(db, filter)
const change = (now, then) => now - then
const moved = (gap) => (gap > 0 ? 'up' : gap < 0 ? 'down' : 'same')
const whole = ({ from, to }) => from.endsWith('-01') && to === lastDay(from.slice(0, 7))
/** Which two stretches of time a question compares. */
function pairOf(scope, today) {
  const span = spanOf(scope, today)
  if (scope.base) {
    const base = { ...scope.base, name: scope.base.period, unit: 'custom' }
    return { span, prior: whole(base) ? { ...base, unit: 'month' } : base, fair: sameLength(span, base) }
  }
  const prior = periodBefore(span)
  const both = whole(span) && whole(prior)
  return {
    span,
    prior: { ...prior, name: nameSpan(prior.from, prior.to, today), unit: both ? 'month' : 'custom' },
    fair: both || sameLength(span, prior),
  }
}
/** What came in and went out in a stretch of time. Borrowed money is not income, and an investment is not spending. */
function kept(db, { from, to }) {
  const rows = during(db.rows, from, to)
  const of = (...types) => rows.filter((row) => types.includes(row.type))
  const spent = expenses(rows)
  const bills = total(spent.filter((row) => row.fixed))
  const earned = total(of('salary', 'income'))
  const all = total(spent)
  return {
    rows,
    earned,
    bills,
    everyday: all - bills,
    spent: all,
    saved: earned - all,
    invested: total(of('invest')),
    borrowed: total(of('borrow')),
    repaid: total(of('repay')),
  }
}

/** Whole rupees, for figures that are an estimate anyway. */
const round = (paise) => Math.round(paise / 100) * 100

module.exports = {
  ...{ rupees, say, plain, count, fullDay, list, total, spanOf, inside, filterOf, rowsOf, subjectOf, basis },
  ...{ pick, change, moved, round, kept, pairOf, clean, periodBefore, sameLength, daysIn, nameSpan },
  ...{ datePart, during, earlier, expenses, label, lastDay },
}
