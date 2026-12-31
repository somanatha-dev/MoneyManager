// Answers about what was spent, earned and kept. Every figure comes from the entries in this ledger.
const p = require('./parts')
const {
  say,
  rupees,
  count,
  inside,
  filterOf,
  rowsOf,
  pick,
  total,
  spanOf,
  subjectOf,
  basis,
  moved,
  kept,
  pairOf,
  earlier,
  clean,
} = p
const { oneOff } = require('../../../Frontend/src/domain/observe.js')
const { words } = require('../../../Frontend/src/domain/suggest.js')
const { allowance } = require('../../../Frontend/src/domain/allowance.js')
const { spentByCategory, openLoans } = require('../../../Frontend/src/domain/insights.js')
const { evenPace, names, shift, summary, unreviewedDates } = require('../../../Frontend/src/domain/model.js')
const { unpaid } = require('../../../Frontend/src/domain/bills.js')
const { goalPlan } = require('../../../Frontend/src/domain/forecast.js')

const signed = (amount) => rupees(amount, true)
const fact = (id, name, amount, more = {}) => ({ id, name, amount: Math.abs(amount), ...more })
const movedFact = (id, name, gap) => fact(id, name, gap, { direction: moved(gap) })
const nameOf = (db, row) => row.note || db.cats.find((cat) => cat.id === row.cat)?.name || names[row.type]

/** The words someone looks for, or the part of them that is in the entries. */
function findText(db, text) {
  const found = (t) => pick(db, { text: t }).length > 0
  const singular = (t) => t.replace(/s\b/g, '')
  const parts = text.split(' ').filter((word) => word.length > 2)
  return [text, singular(text), ...parts, ...parts.map(singular)].find((t) => t.length > 1 && found(t))
}
/** Replaces the words of a question by what is really there. Gives an answer when nothing is. */
function settle(db, scope, span) {
  if (!scope.text) return { scope }
  const text = findText(db, scope.text)
  // "Uber rides" is not there but "ride" is. Then that has to be said.
  const other = text && !text.includes(scope.text.split(' ')[0].replace(/s$/, ''))
  if (text)
    return {
      scope: { ...scope, text },
      other: other ? `“${scope.text}” is not in your entries, but “${text}” is. ` : '',
    }
  return {
    none: {
      scope: { ...scope, text: undefined },
      text: say`I could not find “${scope.text}” in your entries.`,
      follow: ['What did I spend the most on?', `Show my expenses ${inside(span)}`],
      action: { label: 'Search your entries', to: { open: 'search' } },
    },
  }
}
const ahead = (span) => ({
  text: say`${span.name} has not started yet, so nothing is recorded for it.`,
  follow: ['What is due next?'],
})

function limitWords({ over, atLeast, under, atMost }) {
  const parts = []
  if (over != null) parts.push(say`over ${rupees(over)}`)
  if (atLeast != null) parts.push(say`of ${rupees(atLeast)} or more`)
  if (under != null) parts.push(say`under ${rupees(under)}`)
  if (atMost != null) parts.push(say`up to ${rupees(atMost)}`)
  return parts.flatMap((part, i) => (i ? [' and ', ...part] : [' ', ...part]))
}

/** The biggest categories of these entries, each with the entries behind it. */
const byCategory = (db, rows, filter, most = 3) =>
  spentByCategory(db, rows)
    .slice(0, most)
    .map((cat) => ({ name: cat.name, value: cat.amount, filter: { ...filter, cats: [cat.id] } }))

function spending({ db, today, scope: asked }) {
  const span = spanOf(asked, today)
  if (span.ahead) return ahead(span)
  const { scope, none, other: note = '' } = settle(db, asked, span)
  if (none) return none
  const filter = filterOf(scope, span)
  const rows = pick(db, filter)
  const about = subjectOf(scope)
  const limits = limitWords(scope)
  if (!rows.length) {
    const other = pick(db, filterOf(scope, { from: undefined, to: today })).slice(0, 1)[0]
    return {
      text: say`Nothing is recorded${about ? ` for ${about}` : ''}${limits} ${inside(span)}.${other ? ` The last one was on ${p.fullDay(other.date)}.` : ''}`,
      source: basis(db, span, today, rows),
      follow: ['What about last month?', 'What did I spend the most on?'],
      scope,
    }
  }
  const all = total(rows)
  const narrow = about || limits.length
  if (!narrow) {
    const bills = rows.filter((row) => row.fixed)
    const paid = total(bills)
    return {
      text: say`You spent ${rupees(all)} ${inside(span)}.${
        paid ? say` ${rupees(paid)} of it was for bills and ${rupees(all - paid)} was everyday spending.` : ''
      }`,
      metrics: byCategory(db, rows, filter),
      rows: rowsOf(filter, rows),
      source: basis(db, span, today, rows),
      follow: ['Why?', 'What about last month?', 'What was my largest expense?'],
      scope,
    }
  }
  const several = (scope.cats?.length || 0) > 1
  const [largest] = [...rows].sort((a, b) => b.amount - a.amount)
  return {
    text: say`${note}You spent ${rupees(all)} on ${about || 'purchases'}${limits} ${inside(span)}, in ${count(rows.length, 'entry', 'entries')}.${
      rows.length > 2
        ? say` The largest was ${nameOf(db, largest)}, ${rupees(largest.amount)} on ${p.label(largest.date)}.`
        : ''
    }`,
    metrics: several || !scope.cats ? byCategory(db, rows, filter, 5) : undefined,
    rows: rowsOf(filter, rows),
    source: basis(db, span, today, rows),
    follow: ['What about last month?', 'Why?'],
    scope,
  }
}

function list({ db, today, scope: asked }) {
  const span = spanOf(asked, today)
  if (span.ahead) return ahead(span)
  const { scope, none, other: note = '' } = settle(db, asked, span)
  if (none) return none
  const types = scope.types || (scope.text && !scope.cats ? undefined : ['expense'])
  const filter = filterOf(scope, span, types)
  const rows = pick(db, filter)
  const about = subjectOf(scope)
  const limits = limitWords(scope)
  const money =
    types?.includes('expense') || !rows.some((row) => row.type !== 'expense') ? 'expense' : 'entry'
  const many = money === 'expense' ? 'expenses' : 'entries'
  if (!rows.length)
    return {
      text: say`No ${about ? about + ' ' : ''}${many}${limits} ${inside(span)}.`,
      source: basis(db, span, today, rows),
      follow: ['What about last month?', 'What did I spend the most on?'],
      scope,
    }
  return {
    text: say`${note}${count(rows.length, (about ? about + ' ' : '') + money, (about ? about + ' ' : '') + many)}${limits} ${inside(span)}, ${rupees(total(rows))}${rows.length > 1 ? ' together' : ''}.`,
    rows: rowsOf(filter, rows),
    source: basis(db, span, today, rows),
    follow: ['What about last month?', scope.cats ? 'Why?' : 'What did I spend the most on?'],
    scope,
  }
}

/** The same name, however it was typed. The latest spelling is shown. */
function byNote(db, rows) {
  const groups = new Map()
  for (const row of rows) {
    const key = words(nameOf(db, row)) || 'other'
    groups.set(key, {
      key,
      name: groups.get(key)?.name || nameOf(db, row),
      rows: [...(groups.get(key)?.rows || []), row],
    })
  }
  return groups
}

/** What moved between two stretches of time, largest first. Inside one category it goes by description. */
function changesOf(db, now, then, filters, single) {
  if (!single) {
    const ids = [...new Set([...now, ...then].map((row) => row.cat))]
    return ids
      .map((id) => {
        const own = (rows) => total(rows.filter((row) => row.cat === id))
        return {
          name: db.cats.find((cat) => cat.id === id)?.name || 'Other',
          diff: own(now) - own(then),
          now: { ...filters.now, cats: [id] },
          then: { ...filters.then, cats: [id] },
        }
      })
      .filter(({ diff }) => diff)
      .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff))
  }
  const [a, b] = [byNote(db, now), byNote(db, then)]
  const ids = (group) => (group?.rows || []).map((row) => row.id)
  return [...new Set([...a.keys(), ...b.keys()])]
    .map((key) => ({
      name: a.get(key)?.name || b.get(key).name,
      diff: total(a.get(key)?.rows || []) - total(b.get(key)?.rows || []),
      now: { ids: ids(a.get(key)) },
      then: { ids: ids(b.get(key)) },
    }))
    .filter(({ diff }) => diff)
    .sort((x, y) => Math.abs(y.diff) - Math.abs(x.diff))
}

const asksUp = /\b(?:more|higher|up|rise|rose|risen|increas\w*|extra|so (?:much|high))\b/i
const asksDown = /\b(?:less|lower|down|drop\w*|fell|fall\w*|decreas\w*|fewer)\b/i

function compare({ db, today, scope: asked, question }) {
  const { span, prior, fair } = pairOf(asked, today)
  if (span.ahead) return ahead(span)
  const { scope, none } = settle(db, asked, span)
  if (none) return none
  const filters = { now: filterOf(scope, span), then: filterOf(scope, prior) }
  const now = pick(db, filters.now)
  const then = pick(db, filters.then)
  const about = subjectOf(scope)
  const [a, b] = [total(now), total(then)]
  const gap = a - b
  const on = about ? ' on ' + about : ''
  if (prior.to < db.start || !then.length)
    return {
      text: say`You spent ${rupees(a)}${on} ${inside(span)}. There is nothing to compare it with, because ${
        prior.to < db.start
          ? `your records start on ${p.fullDay(db.start)}`
          : `nothing is recorded${about ? ` for ${about}` : ''} ${inside(prior)}`
      }.`,
      metrics: about ? undefined : byCategory(db, now, filters.now),
      rows: rowsOf(filters.now, now),
      source: basis(db, span, today, now),
      follow: ['What did I spend the most on?', 'What was my largest expense?'],
      scope,
    }
  const single = scope.cats?.length === 1 || !!scope.text
  const changes = changesOf(db, now, then, filters, single)
  const everyday = (rows) => rows.filter((row) => !row.fixed)
  const one = oneOff(everyday(now), then, gap)
  const up = changes.filter(({ diff }) => diff > 0)
  const main = (gap >= 0 ? up : changes.filter(({ diff }) => diff < 0))[0]
  const wrong =
    (asksUp.test(question) && gap < 0) || (asksDown.test(question) && !asksUp.test(question) && gap > 0)
  const facts = [
    movedFact('total', about || 'All spending', gap),
    fact('now', 'Spending ' + inside(span), a),
    fact('before', 'Spending ' + inside(prior), b),
    // Descriptions stay here. Inside one category only the number of purchases says more.
    ...(single
      ? [
          { id: 'times', name: 'Purchases ' + inside(span), count: now.length },
          { id: 'timesBefore', name: 'Purchases ' + inside(prior), count: then.length },
        ]
      : changes.slice(0, 4).map(({ name, diff }, i) => movedFact('part' + (i + 1), name, diff))),
  ]
  if (!about) {
    const bills = total(now) - total(everyday(now)) - (b - total(everyday(then)))
    if (bills) facts.push(movedFact('bills', 'Paid bills', bills))
  }
  if (one)
    facts.push(
      fact('single', 'One larger purchase', one.amount),
      fact('without', 'The change without that purchase', gap - one.amount, {
        direction: moved(gap - one.amount),
      })
    )
  const lead =
    gap === 0
      ? say`You spent the same${on} ${inside(span)} as ${inside(prior)}: ${rupees(a)}.`
      : say`${wrong ? (gap < 0 ? 'It is lower, not higher. ' : 'It is higher, not lower. ') : ''}You spent ${rupees(Math.abs(gap))} ${gap > 0 ? 'more' : 'less'}${on} ${inside(span)} than ${inside(prior)}.`
  const reason = one
    ? say` One purchase explains most of it: ${nameOf(db, one)}, ${rupees(one.amount)} on ${p.label(one.date)}. Without it you would have spent ${rupees(Math.abs(gap - one.amount))} ${gap - one.amount > 0 ? 'more' : 'less'}.`
    : main
      ? // Something else may have changed even more the other way, so this says which way it went.
        say` ${main.name} ${main.diff > 0 ? 'rose' : 'fell'} the most, by ${rupees(Math.abs(main.diff))}.`
      : ''
  return {
    text: say`${lead}${single && now.length !== then.length ? ` It was ${count(now.length, 'purchase')} against ${then.length}.` : ''}${reason}`,
    metrics: [
      { name: capital(span.name), value: a, filter: filters.now },
      { name: capital(prior.name), value: b, filter: filters.then },
    ],
    groups: changes.length
      ? { title: single ? 'Change by description' : 'Change by category', list: changes.slice(0, 6) }
      : undefined,
    rows: rowsOf(filters.now, now),
    source: say`${basis(db, span, today, [...now, ...then], true)}${
      fair
        ? ''
        : ` The two stretches are not equally long: ${count(p.daysIn(span), 'day')} against ${count(p.daysIn(prior), 'day')}.`
    }${prior.from < db.start ? ` Your records start on ${p.fullDay(db.start)}, so the earlier part is not complete.` : ''}`,
    follow: [
      !about && main ? `Why did ${main.name} change?` : 'What was my largest expense?',
      'Why are my savings different?',
    ],
    facts: gap && now.length > 1 ? facts : undefined,
    scope,
  }
}
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1)

function chart({ db, today, scope }) {
  const span = spanOf(scope, today)
  const to = scope.point || span.to
  const filter = { from: span.from, to, types: ['expense'] }
  const rows = pick(db, filter)
  const bills = rows.filter((row) => row.fixed)
  const [all, paid] = [total(rows), total(bills)]
  const until = scope.point ? 'by ' + p.label(to) : inside(span)
  if (!rows.length) return { text: say`Nothing is recorded ${until}, so the chart is empty.`, scope }
  return {
    text: paid
      ? say`The pace chart leaves out paid bills, because they are planned. You recorded ${rupees(all)} of expenses ${until}. ${rupees(paid)} of that was for bills, so the chart shows ${rupees(all - paid)} of everyday spending.`
      : say`No bills are recorded ${until}, so the pace chart and your expenses are the same: ${rupees(all)}.`,
    metrics: [
      { name: 'Recorded expenses', value: all, filter },
      { name: 'Paid bills', value: paid, filter: { ...filter, fixed: true } },
      { name: 'Everyday spending', value: all - paid, filter: { ...filter, fixed: false } },
    ],
    rows: rowsOf({ ...filter, fixed: true }, bills),
    source: basis(db, { ...span, to }, today, rows),
    follow: ['Am I on track this month?', 'What did I spend the most on?'],
    scope,
  }
}

/** Entries, a chart point or a filter that someone was looking at. */
function selection({ db, today, scope }) {
  const span = scope.from ? spanOf(scope, today) : null
  const filter = clean(
    scope.ids ? { ids: scope.ids } : { ...filterOf(scope, span || {}, scope.types || ['expense']) }
  )
  const rows = pick(db, filter)
  const spent = p.expenses(rows)
  if (!rows.length)
    return {
      text: say`There is nothing in this selection now.`,
      follow: ['What did I spend the most on?'],
      scope,
    }
  const all = total(spent)
  const [largest] = [...spent].sort((a, b) => b.amount - a.amount)
  const parts = byCategory(db, spent, filter, 4)
  const month = pick(db, {
    from: p.datePart(rows[0].date) + '-01',
    to: earlier(p.lastDay(p.datePart(rows[0].date)), today),
    types: ['expense'],
  })
  const share = total(month) && all <= total(month) ? Math.round((all / total(month)) * 100) : null
  const other = rows.length - spent.length
  return {
    text: spent.length
      ? say`${scope.label ? scope.label + ': ' : ''}${count(spent.length, 'expense')}, ${rupees(all)} together.${
          parts.length > 1 ? say` ${parts[0].name} is the largest part, ${rupees(parts[0].value)}.` : ''
        }${spent.length > 1 ? say` The largest single one is ${nameOf(db, largest)}, ${rupees(largest.amount)} on ${p.label(largest.date)}.` : ''}${
          share != null && spent.length < month.length
            ? ` That is ${share}% of everything recorded in ${p.label(rows[0].date, { month: 'long' })}.`
            : ''
        }`
      : say`${count(rows.length, 'entry', 'entries')} without any spending: ${[...new Set(rows.map((row) => names[row.type].toLowerCase()))].join(', ')}.`,
    metrics: parts.length > 1 ? parts : undefined,
    rows: rowsOf(filter, spent.length ? spent : rows),
    source:
      other && spent.length
        ? say`${count(other, 'other entry', 'other entries')} in this selection ${other === 1 ? 'is' : 'are'} not spending.`
        : undefined,
    follow: [
      ...(scope.from && !scope.ids ? ['Compare it with the time before'] : []),
      'What did I spend the most on?',
    ],
    scope,
  }
}

function top({ db, today, scope: asked }) {
  const span = spanOf(asked, today)
  if (span.ahead) return ahead(span)
  const scope = { ...asked, text: undefined }
  const filter = filterOf(scope, span)
  const rows = pick(db, filter)
  if (!rows.length)
    return { text: say`Nothing is recorded ${inside(span)}.`, follow: ['What about last month?'], scope }
  const cats = spentByCategory(db, rows)
  const everyday = spentByCategory(
    db,
    rows.filter((row) => !row.fixed)
  )
  const [first] = cats
  const other = everyday[0] && everyday[0].id !== first.id ? everyday[0] : null
  return {
    text: say`${first.name} took the most ${inside(span)}: ${rupees(first.amount)} of ${rupees(total(rows))}.${
      other ? say` Apart from bills it was ${other.name}, ${rupees(other.amount)}.` : ''
    }`,
    bars: {
      title: 'Spending by category',
      list: cats
        .slice(0, 7)
        .map((cat) => ({ name: cat.name, value: cat.amount, filter: { ...filter, cats: [cat.id] } })),
    },
    rows: rowsOf(filter, rows),
    source: basis(db, span, today, rows),
    follow: [
      `Why did ${(other || first).name} change?`,
      'What was my largest expense?',
      'What about last month?',
    ],
    scope,
  }
}

function largest({ db, today, scope: asked }) {
  const span = spanOf(asked, today)
  if (span.ahead) return ahead(span)
  const { scope, none } = settle(db, asked, span)
  if (none) return none
  const rows = pick(db, filterOf(scope, span)).sort((a, b) => b.amount - a.amount)
  if (!rows.length)
    return { text: say`Nothing is recorded ${inside(span)}.`, follow: ['What about last month?'], scope }
  const five = rows.slice(0, 5)
  const everyday = rows.find((row) => !row.fixed)
  const [first] = five
  return {
    text: say`Your largest expense ${inside(span)} was ${nameOf(db, first)}, ${rupees(first.amount)}${span.from === span.to ? '' : ` on ${p.label(first.date)}`}.${
      first.fixed && everyday
        ? say` Apart from bills it was ${nameOf(db, everyday)}, ${rupees(everyday.amount)} on ${p.label(everyday.date)}.`
        : ''
    }`,
    rows: rowsOf({ ids: five.map((row) => row.id) }, five),
    source: say`The ${count(five.length, 'largest', 'largest')} of ${count(rows.length, 'expense')}.`,
    follow: ['What did I spend the most on?', 'What about last month?'],
    scope,
  }
}

function average({ db, today, scope: asked, question }) {
  const span = spanOf(asked, today)
  if (span.ahead) return ahead(span)
  const { scope, none } = settle(db, asked, span)
  if (none) return none
  const from = span.from < db.start ? db.start : span.from
  const own = { ...span, from }
  const narrowed = subjectOf(scope)
  const filter = { ...filterOf(scope, own), ...(narrowed ? {} : { fixed: false }) }
  const rows = pick(db, filter)
  const length = p.daysIn(own)
  if (!rows.length || length < 1) return { text: say`Nothing is recorded ${inside(span)}.`, scope }
  const weekly = /\bweek/i.test(question)
  const each = p.round((total(rows) * (weekly ? 7 : 1)) / length)
  return {
    text: say`You spend about ${rupees(each)} a ${weekly ? 'week' : 'day'}${narrowed ? ' on ' + narrowed : ', apart from bills'}. That is ${rupees(total(rows))} over ${count(length, 'day')} ${inside(own)}.`,
    rows: rowsOf(filter, rows),
    source: basis(db, own, today, rows),
    follow: ['How much can I still spend?', 'What about last month?'],
    scope,
  }
}

/** Money earned and spent in a stretch of time. Loans and investments are neither. */
function savings({ db, today, scope, question }) {
  const { span, prior, fair } = pairOf(scope, today)
  const period = ({ from, to }) => ({ from, to })
  const now = kept(db, span)
  const compared =
    /\b(?:why|down|less|lower|drop\w*|fell|up|more|higher|change\w*|differ\w*|than|compar\w*)\b/i.test(
      question
    )
  const before = prior.from >= db.start && compared ? kept(db, prior) : null
  const about = [
    { name: 'Money earned', value: now.earned, filter: { ...period(span), types: ['salary', 'income'] } },
    {
      name: 'Everyday spending',
      value: now.everyday,
      filter: { ...period(span), types: ['expense'], fixed: false },
    },
    { name: 'Bills', value: now.bills, filter: { ...period(span), types: ['expense'], fixed: true } },
  ]
  const aside = now.invested
    ? say` You also moved ${rupees(now.invested)} to investments. That is money you kept, not spending.`
    : ''
  const status = now.earned
    ? say`You kept ${rupees(now.saved)} of the ${rupees(now.earned)} you earned ${inside(span)}.`
    : say`No income is recorded ${inside(span)}, and you spent ${rupees(now.spent)}.`
  if (!before)
    return {
      text: say`${status}${aside}${compared ? ' There is nothing earlier to compare it with.' : ''}`,
      metrics: about,
      source: basis(db, span, today, now.rows),
      follow: ['Why did my spending change?', 'What did I spend the most on?'],
      scope,
    }
  const gap = now.saved - before.saved
  const parts = [
    { id: 'income', name: 'Money earned', gap: now.earned - before.earned, helps: 1 },
    { id: 'everyday', name: 'Everyday spending', gap: now.everyday - before.everyday, helps: -1 },
    { id: 'bills', name: 'Bills', gap: now.bills - before.bills, helps: -1 },
  ]
  const falsePremise = asksDown.test(question) && gap >= 0
  const falseUp = asksUp.test(question) && !asksDown.test(question) && gap <= 0
  const pull = parts
    .filter((x) => x.gap && Math.sign(x.gap * x.helps) === Math.sign(gap))
    .sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap))
  const one = oneOff(
    pick(db, { ...period(span), types: ['expense'], fixed: false }),
    pick(db, { ...period(prior), types: ['expense'] }),
    now.spent - before.spent
  )
  const verb = (x) =>
    say`${x.name.toLowerCase()} ${x.gap > 0 ? 'rose' : 'fell'} by ${rupees(Math.abs(x.gap))}`
  const lead =
    gap === 0
      ? say`You kept the same as ${inside(prior)}: ${rupees(now.saved)}.`
      : say`${falsePremise ? 'Your savings are not down. ' : falseUp ? 'Your savings are not up. ' : ''}You kept ${rupees(Math.abs(gap))} ${gap > 0 ? 'more' : 'less'} ${inside(span)} than ${inside(prior)}.`
  const because = pull.length
    ? say` Your ${verb(pull[0])}${pull[1] ? say`, and your ${verb(pull[1])}` : ''}.`
    : ''
  const single = one ? say` One purchase stands out: ${nameOf(db, one)}, ${rupees(one.amount)}.` : ''
  const salaryLate =
    !p.during(db.rows, span.from, span.to).some((row) => row.type === 'salary') &&
    before.earned > 0 &&
    now.earned < before.earned
  return {
    text: say`${lead}${because}${single}${salaryLate ? ' No salary is recorded for this time yet.' : ''}${aside}`,
    metrics: about,
    groups: {
      title: 'What changed',
      list: parts
        .filter((x) => x.gap)
        .map((x) => {
          const { filter } = about.find(({ name }) => name === x.name)
          return { name: x.name, diff: x.gap, now: filter, then: { ...filter, ...period(prior) } }
        }),
    },
    source: say`${basis(db, span, today, [...now.rows, ...before.rows], true)} The changes above add up to the whole difference.${fair ? '' : ' The two stretches are not equally long.'}`,
    follow: ['Why did my spending change?', 'Help me plan next month’s budget'],
    facts: gap
      ? [
          movedFact('kept', 'Money kept', gap),
          ...parts.filter((x) => x.gap).map((x) => movedFact(x.id, x.name, x.gap)),
          ...(one ? [fact('single', 'One larger purchase', one.amount)] : []),
          ...(now.invested
            ? [fact('invested', 'Moved to investments, which is not spending', now.invested)]
            : []),
        ]
      : undefined,
    scope,
  }
}

function income({ db, today, scope: asked }) {
  const span = spanOf(asked, today)
  const types = asked.types || ['salary', 'income']
  const { scope, none } = settle(db, asked, span)
  if (none) return none
  const filter = filterOf(scope, span, types)
  const rows = pick(db, filter)
  const salary = types.length === 1
  if (!rows.length) {
    const included = db.included && db.included === span.from.slice(0, 7)
    return {
      text: say`No ${salary ? 'salary' : 'income'} is recorded ${inside(span)}.${included ? ' That month’s salary was already part of your starting cash.' : ''}`,
      action: {
        label: salary ? 'Record salary' : 'Record income',
        to: { open: 'entry', with: { type: salary ? 'salary' : 'income' } },
      },
      follow: ['What about last month?'],
      scope,
    }
  }
  const paid = rows.filter((row) => row.type === 'salary')
  return {
    text: salary
      ? say`Yes. ${rupees(total(paid))} salary is recorded on ${p.label(paid[0].date)}.`
      : say`You earned ${rupees(total(rows))} ${inside(span)}.${paid.length && paid.length < rows.length ? say` ${rupees(total(paid))} of it was salary.` : ''} Borrowed money is not counted as income.`,
    rows: rowsOf(filter, rows),
    source: basis(db, span, today, rows),
    follow: ['How much did I save?', 'What about last month?'],
    scope,
  }
}

function invest({ db, today, scope: asked }) {
  const span = spanOf(asked, today)
  const filter = filterOf({ ...asked, text: undefined }, span, ['invest'])
  const rows = pick(db, filter)
  if (!rows.length)
    return {
      text: say`No investment transfers are recorded ${inside(span)}.`,
      follow: ['What about last month?', 'How much did I save?'],
      scope: asked,
    }
  return {
    text: say`You moved ${rupees(total(rows))} to investments ${inside(span)}, in ${count(rows.length, 'entry', 'entries')}. It lowers your cash, but it is not spending.`,
    rows: rowsOf(filter, rows),
    source: basis(db, span, today, rows),
    follow: ['What about last month?', 'How much did I save?'],
    scope: asked,
  }
}

function cash({ db, today, scope }) {
  const data = summary(db, p.datePart(today) + '-01', today)
  const owed = openLoans(db).reduce((sum, loan) => sum + loan.rest, 0)
  return {
    text: say`You have ${rupees(data.cash)} in cash, going by your entries.${data.cash < 0 ? ' It cannot really be below zero, so something is probably missing.' : ''}${
      owed ? say` You still owe ${rupees(owed)}, which is not taken off.` : ''
    }`,
    metrics: [
      { name: 'Cash balance', value: data.cash },
      ...(owed ? [{ name: 'Still owed', value: owed }] : []),
      ...(data.left == null ? [] : [{ name: 'Left of this month’s limit', value: data.left }]),
    ],
    source: say`Starting cash, plus everything that came in, minus everything that went out.`,
    action: { label: 'See how it adds up', to: { open: 'cash' } },
    follow: ['What is due before payday?', 'Where did my money go?'],
    scope,
  }
}

function flow({ db, today, scope }) {
  const span = spanOf(scope, today)
  if (span.ahead) return ahead(span)
  const { rows, opening, cash: closing } = summary(db, span.from, span.to)
  const x = kept(db, span)
  const period = { from: span.from, to: span.to }
  const lines = [
    ['Money earned', x.earned, ['salary', 'income']],
    ['Borrowed', x.borrowed, ['borrow']],
    ['Spent', -x.spent, ['expense']],
    ['Moved to investments', -x.invested, ['invest']],
    ['Loans paid back', -x.repaid, ['repay']],
  ].filter(([, value]) => value)
  return {
    text: say`You had ${rupees(opening)} when ${span.name} started and ${rupees(closing)} ${span.to === today ? 'now' : 'at the end'}. ${rupees(x.earned + x.borrowed)} came in and ${rupees(x.spent + x.invested + x.repaid)} went out.`,
    metrics: [
      { name: 'At the start', value: opening },
      ...lines.map(([name, value, types]) => ({ name, value, filter: { ...period, types } })),
      { name: span.to === today ? 'Cash now' : 'Cash at the end', value: closing },
    ],
    source: basis(db, span, today, rows),
    follow: ['What did I spend the most on?', 'How much did I save?'],
    scope,
  }
}

const noLimit = (scope) => ({
  text: say`You have not set a monthly limit, so there is nothing to measure against.`,
  action: { label: 'Set a limit', to: { open: 'budget' } },
  follow: ['How much do I spend a day?', 'Help me plan next month’s budget'],
  scope,
})

function limit({ db, today, scope }) {
  const plan = allowance(db, today)
  if (!plan) return noLimit(scope)
  const { budget, spent, before, kept: aside, free, daily, last, pending, money, isShort } = plan
  const payday = plan.payday && 'payday on ' + p.label(plan.payday)
  const until = money?.late ? 'your salary comes' : payday || p.label(last)
  return {
    text:
      free < 0
        ? say`You are ${rupees(-free)} past what your limit leaves for this month, once your bills are counted.`
        : isShort
          ? say`You have ${rupees(money.free)} until ${until}, without what is due before then. That is about ${rupees(daily)} a day. Your limit would allow more, but the money is not there.`
          : say`You have ${rupees(free)} left to spend until ${p.label(last)}. That is about ${rupees(daily)} a day.`,
    metrics: [
      { name: 'Monthly limit', value: budget },
      {
        name: 'Spent so far',
        value: spent,
        filter: { from: p.datePart(today) + '-01', to: today, types: ['expense'] },
      },
      { name: 'Kept for bills', value: aside },
      ...(before ? [{ name: 'The days before you started', value: before }] : []),
      { name: isShort ? 'Left of the limit' : 'Left to spend', value: free },
      ...(isShort ? [{ name: 'Money you have for it', value: money.free }] : []),
    ],
    source: pending
      ? say`${count(pending, 'bill')} without an amount ${pending === 1 ? 'is' : 'are'} not counted.`
      : say`Bills that are still to come are kept aside.`,
    follow: ['Am I on track this month?', 'What is due before payday?'],
    scope,
  }
}

function pace({ db, today, scope }) {
  const month = p.datePart(today)
  const data = summary(db, month + '-01', today)
  if (data.dailyLimit == null) return noLimit(scope)
  const passed = Number(today.slice(8))
  const even = evenPace(db, month, passed, data.dailyLimit)
  const gap = data.everyday - even
  const filter = { from: month + '-01', to: today, types: ['expense'], fixed: false }
  const rows = pick(db, filter)
  return {
    text: gap
      ? say`You have spent ${rupees(Math.abs(gap))} ${gap > 0 ? 'more' : 'less'} than an even pace for your limit by today. Bills are not part of this.`
      : say`You are exactly at an even pace for your limit.`,
    metrics: [
      { name: 'Everyday spending', value: data.everyday, filter },
      { name: 'Even pace by today', value: even },
      { name: 'Limit without bills', value: data.dailyLimit },
      ...byCategory(db, rows, filter),
    ],
    rows: rowsOf(filter, rows),
    source: basis(db, { from: filter.from, to: today }, today, rows),
    follow: ['How much can I still spend?', 'Why did my spending change?'],
    facts:
      gap && rows.length > 1
        ? [
            fact('pace', gap > 0 ? 'Ahead of an even pace' : 'Below an even pace', gap, {
              direction: moved(gap),
            }),
            fact('everyday', 'Everyday spending so far', data.everyday),
            ...byCategory(db, rows, filter).map(({ name, value }, i) => fact('part' + (i + 1), name, value)),
          ]
        : undefined,
    scope,
  }
}

function review({ db, today, scope }) {
  // In the first days of a month, the month that just ended is the one worth looking at.
  const early = !scope.from && Number(today.slice(8)) <= 3
  const last = shift(p.datePart(today) + '-01', -1)
  const span = spanOf(
    early
      ? {
          from: last.slice(0, 7) + '-01',
          to: last,
          unit: 'month',
          period: p.nameSpan(last.slice(0, 7) + '-01', last, today),
        }
      : scope,
    today
  )
  if (span.ahead) return ahead(span)
  const { prior } = pairOf({ from: span.from, to: span.to, unit: span.unit, period: span.name }, today)
  const now = kept(db, span)
  const period = { from: span.from, to: span.to }
  if (!now.rows.length)
    return { text: say`Nothing is recorded ${inside(span)}.`, follow: ['What about last month?'], scope }
  const then = prior.from >= db.start ? kept(db, prior) : null
  const filters = {
    now: { ...period, types: ['expense'] },
    then: { from: prior.from, to: prior.to, types: ['expense'] },
  }
  const changes = then ? changesOf(db, pick(db, filters.now), pick(db, filters.then), filters) : []
  const month = span.unit === 'month' && summary(db, span.from, span.to)
  const paid = now.rows.filter((row) => row.bill || (row.type === 'expense' && row.fixed))
  const goals = (db.goals || []).filter((goal) => !goal.done)
  const spentGap = then && now.spent - then.spent
  const ended = span.to < today
  return {
    text: say`${capital(span.name)}${ended ? '' : ' so far'}: you earned ${rupees(now.earned)} and spent ${rupees(now.spent)}.${
      spentGap
        ? say` That is ${rupees(Math.abs(spentGap))} ${spentGap > 0 ? 'more' : 'less'} than ${inside(prior)}.`
        : ''
    }${changes[0] ? say` ${changes[0].name} changed the most, by ${signed(changes[0].diff)}.` : ''}${
      month && month.budget != null
        ? month.left >= 0
          ? say` You ${ended ? 'stayed' : 'are'} ${rupees(month.left)} under your limit.`
          : say` You ${ended ? 'went' : 'are'} ${rupees(-month.left)} over your limit.`
        : ''
    }`,
    metrics: [
      { name: 'Money earned', value: now.earned, filter: { ...period, types: ['salary', 'income'] } },
      { name: 'Everyday spending', value: now.everyday, filter: { ...filters.now, fixed: false } },
      { name: `Bills (${paid.length} paid)`, value: now.bills, filter: { ...filters.now, fixed: true } },
      { name: 'Kept', value: now.saved },
      ...(now.invested
        ? [{ name: 'Moved to investments', value: now.invested, filter: { ...period, types: ['invest'] } }]
        : []),
      ...(now.borrowed
        ? [{ name: 'Borrowed, not income', value: now.borrowed, filter: { ...period, types: ['borrow'] } }]
        : []),
      ...(now.repaid
        ? [{ name: 'Loans paid back', value: now.repaid, filter: { ...period, types: ['repay'] } }]
        : []),
      ...goals
        .slice(0, 2)
        .map((goal) => ({ name: `${goal.name}, put aside`, value: goal.saved, note: goalNote(goal, today) })),
    ],
    groups: changes.length ? { title: 'Change by category', list: changes.slice(0, 5) } : undefined,
    source: say`${basis(db, span, today, now.rows)}${then ? '' : ' There is no earlier time to compare it with.'}${
      month && month.budget == null ? ' No limit was set.' : ''
    }`,
    follow: [
      spentGap ? 'Why did my spending change?' : 'What was my largest expense?',
      'Help me plan next month’s budget',
    ],
    facts:
      then && spentGap
        ? [
            movedFact('spent', 'All spending', spentGap),
            movedFact('kept', 'Money kept', now.saved - then.saved),
            ...changes.slice(0, 3).map(({ name, diff }, i) => movedFact('part' + (i + 1), name, diff)),
            ...(month && month.budget != null
              ? [
                  fact(
                    'limit',
                    month.left >= 0 ? 'Still under the limit by' : 'Over the limit by',
                    month.left
                  ),
                ]
              : []),
          ]
        : undefined,
    scope: { ...scope, ...period, unit: span.unit, period: span.name },
  }
}
function goalNote(goal, today) {
  const plan = goalPlan(goal, today)
  return plan?.count
    ? `${count(plan.count, 'more part')}, until ${p.label(plan.finish, { month: 'long', year: 'numeric' })}`
    : 'Reached'
}

function since({ db, today, scope }) {
  const last = Object.keys(db.reviewed)
    .filter((day) => db.reviewed[day] && day <= today)
    .sort()
    .at(-1)
  if (!last)
    return {
      text: say`You have not checked a day yet. The nightly review asks whether a day is complete.`,
      action: { label: 'Check today', to: { open: 'review', with: { date: today } } },
      follow: ['How was this month?'],
      scope,
    }
  const from = shift(last, 1)
  const missed = unreviewedDates(db, db.start, last).slice(-7)
  if (from > today)
    return {
      text: say`You have already checked today. ${missed.length ? `${count(missed.length, 'earlier day')} still ${missed.length === 1 ? 'needs' : 'need'} a look.` : 'Nothing is new since then.'}`,
      action: missed.length
        ? { label: `Check ${p.label(missed[0])}`, to: { open: 'review', with: { date: missed[0] } } }
        : undefined,
      follow: ['How was this month?', 'What is due next?'],
      scope,
    }
  const filter = { from, to: today }
  const rows = pick(db, filter)
  const spent = p.expenses(rows)
  const bills = spent.filter((row) => row.bill)
  const due = unpaid(db, today).filter((item) => item.due >= from && item.due <= today)
  const open = unreviewedDates(db, from, today)
  return {
    text: rows.length
      ? say`Since ${p.label(last)}, the last day you checked, you recorded ${count(rows.length, 'entry', 'entries')}. You spent ${rupees(total(spent))}${bills.length ? `, including ${count(bills.length, 'bill')}` : ''}.${
          due.length
            ? ` ${count(due.length, 'bill')} became due and ${due.length === 1 ? 'is' : 'are'} not recorded.`
            : ''
        }`
      : say`Nothing is recorded since ${p.label(last)}, the last day you checked.${due.length ? ` ${count(due.length, 'bill')} became due.` : ''}`,
    metrics: byCategory(db, spent, { ...filter, types: ['expense'] }),
    rows: rows.length ? rowsOf(filter, rows) : undefined,
    bills: due.length ? due.map(billLine) : undefined,
    source: say`${count(open.length, 'day')} to check, from ${p.label(from)}.`,
    action: {
      label: `Check ${p.label(open[0] || today)}`,
      to: { open: 'review', with: { date: open[0] || today } },
    },
    follow: ['How was this month?', 'What is due next?'],
    scope,
  }
}
const billLine = ({ key, b, due, amount, estimate }) => ({
  key,
  name: b.name,
  due,
  amount: amount ?? null,
  estimate: !!(estimate && amount),
})

module.exports = {
  ...{
    spending,
    list,
    compare,
    chart,
    selection,
    top,
    largest,
    average,
    savings,
    income,
    invest,
    cash,
    flow,
  },
  ...{ limit, pace, review, since },
  ...{ billLine, fact, movedFact, nameOf, goalNote },
}
