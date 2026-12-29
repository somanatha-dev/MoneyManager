// Answers about habits: days of the week, how often, shares of a whole, and two things side by side.
const p = require('./parts')
const { say, rupees, count, total, inside, spanOf, filterOf, subjectOf, pick, rowsOf, basis, round } = p
const { shift } = require('../../../Frontend/src/domain/model.js')

const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const weekdayOf = (date) => new Date(date + 'T00:00:00Z').getUTCDay()
/** A share in whole percent, or nothing without a whole. */
const share = (part, all) => (all > 0 ? Math.round((part * 100) / all) : null)

/** What a day costs on average, by the days of the week. Two weeks are the least that says anything. */
function rhythm(db, { from, to }, filter = { types: ['expense'], fixed: false }) {
  const first = from < db.start ? db.start : from
  const rows = pick(db, { ...filter, from: first, to })
  const list = weekdays.map((name) => ({ name, days: 0, spent: 0 }))
  for (let day = first; day <= to; day = shift(day, 1)) list[weekdayOf(day)].days++
  for (const row of rows) list[weekdayOf(row.date)].spent += row.amount
  if (!rows.length || list.some(({ days }) => days < 2)) return null
  const each = (some) =>
    round(some.reduce((all, x) => all + x.spent, 0) / some.reduce((all, x) => all + x.days, 0))
  const days = list.map((day) => ({ name: day.name, each: each([day]) }))
  return {
    from: first,
    rows,
    days,
    each: each(list),
    week: each(list.slice(1, 6)),
    weekend: each([list[0], list[6]]),
    top: [...days].sort((a, b) => b.each - a.each)[0],
    least: [...days].sort((a, b) => a.each - b.each)[0],
  }
}
/** Eight weeks, so that one unusual day does not decide. */
const lately = (today) => ({ from: shift(today, -55), to: today })

function days({ db, today, scope, question }) {
  const span = scope.from ? spanOf(scope, today) : lately(today)
  const about = subjectOf(scope)
  const filter = filterOf(scope, {}, ['expense'])
  const found = rhythm(db, span, about ? filter : { ...filter, fixed: false })
  if (!found)
    return {
      text: say`I need at least two full weeks of ${about ? about + ' ' : ''}entries to compare the days of a week.`,
      follow: ['What is my average spending per day?'],
      scope,
    }
  const { week, weekend, top, least } = found
  const on = about ? ' on ' + about : ', apart from bills'
  const what = about ? ' on ' + about : ''
  const gap = Math.abs(weekend - week)
  const text = /\bweekends?\b|\bweekdays?\b/i.test(question)
    ? say`${gap ? say`You spend ${weekend > week ? 'more' : 'less'}${what} on weekends: about ` : say`You spend the same${what} every day: about `}${rupees(weekend)} on a Saturday or Sunday and ${rupees(week)} on another day${about ? '' : on}.`
    : /\b(?:least|less|cheap\w*|lowest)\b/i.test(question)
      ? say`${least.name} is your cheapest day, with about ${rupees(least.each)}${on}. ${top.name} costs the most, about ${rupees(top.each)}.`
      : say`${top.name} is your most expensive day, with about ${rupees(top.each)}${on}. ${least.name} costs the least, about ${rupees(least.each)}.`
  const to = span.to
  return {
    text,
    bars: {
      title: 'An average day',
      list: [...found.days.slice(1), found.days[0]].map(({ name, each }) => ({ name, value: each })),
    },
    source: say`From ${count(found.rows.length, 'entry', 'entries')}, ${p.nameSpan(found.from, to, today)}.`,
    follow: ['What is my average spending per day?', 'What was my largest expense?'],
    scope,
  }
}

function times({ db, today, scope }) {
  const span = spanOf(scope, today)
  const filter = filterOf(scope, span)
  const rows = pick(db, filter)
  const about = subjectOf(scope)
  if (!rows.length)
    return {
      text: say`Nothing is recorded${about ? ` for ${about}` : ''} ${inside(span)}.`,
      source: basis(db, span, today, rows),
      follow: ['What did I spend the most on?'],
      scope,
    }
  const from = span.from < db.start ? db.start : span.from
  const every = p.daysIn({ from, to: span.to }) / rows.length
  return {
    text: say`${count(rows.length, 'time', 'times')} ${inside(span)}${about ? ` for ${about}` : ''}, ${rupees(total(rows))}${rows.length > 1 ? ' together' : ''}.${
      rows.length > 1
        ? say` That is ${every < 1.5 ? 'about once a day' : `about every ${Math.round(every)} days`}, with ${rupees(round(total(rows) / rows.length))} each time on average.`
        : ''
    }`,
    rows: rowsOf(filter, rows),
    source: basis(db, span, today, rows),
    follow: ['What about last month?', 'Why?'],
    scope,
  }
}

function part({ db, today, scope }) {
  const span = spanOf(scope, today)
  const { earned, spent, saved } = p.kept(db, span)
  const about = subjectOf(scope)
  const filter = filterOf(scope, span)
  const rows = pick(db, filter)
  const own = total(rows)
  const [ofIncome, ofSpending] = [share(own, earned), share(own, spent)]
  const metrics = [
    { name: about || 'Spent', value: own, filter },
    ...(about ? [{ name: 'All spending', value: spent, filter: filterOf({}, span) }] : []),
    ...(earned
      ? [
          {
            name: 'Money earned',
            value: earned,
            filter: { from: span.from, to: span.to, types: ['salary', 'income'] },
          },
        ]
      : []),
  ]
  const time = inside(span)
  return {
    text: !own
      ? say`Nothing is recorded${about ? ` for ${about}` : ''} ${time}.`
      : about
        ? say`${about} took ${
            earned ? say`${ofIncome}% of the ${rupees(earned)} you earned and ` : ''
          }${ofSpending}% of the ${rupees(spent)} you spent ${time}.${earned ? '' : ' No income is recorded for it.'}`
        : earned
          ? say`You spent ${ofIncome}% of the ${rupees(earned)} you earned ${time}${saved > 0 ? ` and kept ${100 - ofIncome}%` : ''}.`
          : say`You spent ${rupees(spent)} ${time}, but no income is recorded to compare it with.`,
    metrics: own ? metrics : undefined,
    source: basis(db, span, today, rows),
    follow: ['What did I spend the most on?', 'What about last month?'],
    scope,
  }
}

/** "Dining or transport?" `sides` has what the question named, each with its categories. */
function sides({ db, today, scope, sides: named }) {
  const span = spanOf(scope, today)
  const all =
    named ||
    (scope.cats || []).map((id) => ({
      cats: [id],
      name: db.cats.find((cat) => cat.id === id)?.name || 'Other',
    }))
  const list = all
    .map(({ cats, name }) => {
      const filter = filterOf({ ...scope, cats, name: undefined }, span)
      return { name, value: total(pick(db, filter)), filter }
    })
    .sort((a, b) => b.value - a.value)
  const [first, second] = list
  const rows = pick(db, filterOf(scope, span))
  const gap = first.value - (second?.value ?? 0)
  return {
    text: !first.value
      ? say`Nothing is recorded for ${scope.name} ${inside(span)}.`
      : say`You spent ${rupees(first.value)} on ${first.name} and ${rupees(second.value)} on ${second.name} ${inside(span)}. ${
          gap ? say`That is ${rupees(gap)} more on ${first.name}.` : 'That is the same.'
        }`,
    bars: first.value ? { title: 'Side by side', list } : undefined,
    rows: rows.length ? rowsOf(filterOf(scope, span), rows) : undefined,
    source: basis(db, span, today, rows),
    follow: ['What about last month?', 'What did I spend the most on?'],
    scope,
  }
}

module.exports = { days, times, part, sides, rhythm, lately, share }
