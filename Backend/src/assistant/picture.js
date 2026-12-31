// A small picture of someone's money, for questions that no fixed answer fits. It has totals only: no entry, no
// description and no name of a person. Every figure has an id, and the AI may only refer to figures by that id.
const p = require('./parts')
const { redact } = require('./redact')
const { readAmounts } = require('../../../Frontend/src/domain/language.js')
const { lately, rhythm, share } = require('./habits')
const { placeOf, placeOfChange } = require('./ranks')
const { oneOff } = require('../../../Frontend/src/domain/observe.js')
const { allowance } = require('../../../Frontend/src/domain/allowance.js')
const { openLoans, spentByCategory } = require('../../../Frontend/src/domain/insights.js')
const { forecast, goalPlan, monthlyBills } = require('../../../Frontend/src/domain/forecast.js')
const { advance, summary } = require('../../../Frontend/src/domain/model.js')

const { total, expenses, label, lastDay, datePart, kept, pairOf, round } = p
const most = { categories: 6, inReport: 9, goals: 3 }

/** Numbers in a question, such as "50,000" or "6 months". The AI can count with them, but never writes them. */
function asked(question) {
  const amounts = readAmounts(question).map(({ value }) => ({
    about: 'amount in the question',
    amount: value,
  }))
  const counts = [...question.matchAll(/\b(\d{1,3})\s*(times|days?|weeks?|months?|years?|%|percent)/gi)].map(
    ([, n, unit]) =>
      /%|percent/i.test(unit)
        ? { about: 'percentage in the question', percent: Number(n) }
        : { about: `number of ${unit.toLowerCase()} in the question`, count: Number(n) }
  )
  return [...amounts, ...counts].slice(0, 5)
}

/**
 * `facts` are the figures, `lines` is how the AI reads them. A line with the name of a person in it is left out.
 * `scope` says which time to look at. Without one it is this month. `report` is for a file about that time. It says
 * which time came before, so that the words and the tables compare with the same one, or null when there is none. It also
 * has more categories, and nothing that only helps on the day itself, such as what is left until the next salary.
 */
function picture({ db, today, scope = {}, question = '', names = [], report }) {
  const { from, to, unit, period: called } = scope
  const { span, prior } = pairOf(p.clean({ from, to, unit, period: called, base: report?.before }), today)
  const now = kept(db, span)
  const before = prior.from >= db.start && report?.before !== null ? kept(db, prior) : null
  const facts = []
  const lines = []
  const period = { from: span.from, to: span.to }
  const earlier = { from: prior.from, to: prior.to }
  /** One line about one thing. `figures` are `[id, what the figure is, the figure, more]`. */
  function line(about, figures, more = {}) {
    if (redact(about, names) !== about.replace(/\s+/g, ' ').trim()) return
    const shown = []
    for (const [id, what, figure, own = {}] of figures) {
      const [kind, value] = Object.entries(figure)[0]
      if (value == null || !Number.isFinite(value)) continue
      // How it is called on the screen. The other name also says what the figure is about, to check sentences.
      const title =
        what === 'now' ? about : what === 'before' ? `${about}, ${prior.name}` : `${about}, ${what}`
      facts.push({ id, name: `${about}, ${what}`, title, ...figure, ...more, ...own })
      shown.push(
        `${id}=${kind === 'amount' ? Math.round(value / 100) : value + (kind === 'percent' ? '%' : '')} ${what}`
      )
    }
    if (shown.length) lines.push(`${about}: ${shown.join('; ')}`)
  }
  const moved = (gap) => ({ direction: p.moved(gap) })
  const gapLine = (id, gap, own) =>
    gap
      ? [
          [
            ...[id, gap > 0 ? 'more than before' : 'less than before', { amount: Math.abs(gap) }],
            { ...moved(gap), ...own },
          ],
        ]
      : []
  const expense = { types: ['expense'] }

  line('All spending', [
    ['spent', 'now', { amount: now.spent }, { when: 'now', filter: { ...period, ...expense } }],
    ...(before
      ? [
          [
            'spentBefore',
            'before',
            { amount: before.spent },
            { when: 'before', filter: { ...earlier, ...expense } },
          ],
          ...gapLine('spentChange', now.spent - before.spent),
        ]
      : []),
    ['spentShare', 'of the income', { percent: share(now.spent, now.earned) }],
  ])
  line(
    'Income',
    [
      [
        'earned',
        'now',
        { amount: now.earned },
        { when: 'now', filter: { ...period, types: ['salary', 'income'] } },
      ],
      ...(before ? [['earnedBefore', 'before', { amount: before.earned }, { when: 'before' }]] : []),
    ],
    { subject: 'income' }
  )
  line('Money kept', [
    ['kept', 'income less spending', { amount: now.saved }],
    ['keptShare', 'of the income', { percent: now.saved >= 0 ? share(now.saved, now.earned) : null }],
    ...(before ? [['keptBefore', 'before', { amount: before.saved }, { when: 'before' }]] : []),
  ])
  const paid = expenses(now.rows)
  const levels = ['Necessary', 'Moderate', 'Unnecessary'].map((name, level) => {
    const amount = total(paid.filter((row) => row.level === level))
    return [name, amount, { ...period, ...expense, level }]
  })
  // The places are for checking sentences, and are not sent.
  const levelTotals = levels.map(([, amount]) => amount)
  for (const [name, amount, filter] of levels)
    if (amount) {
      const own = { ...placeOf('level', amount, levelTotals), whole: now.spent }
      line(`Marked ${name.toLowerCase()}`, [
        ['level' + name, 'now', { amount }, { filter, ...own }],
        ['level' + name + 'Share', 'of all spending', { percent: share(amount, now.spent) }, own],
      ])
    }
  line(
    'Paid bills',
    [
      [
        'bills',
        'now',
        { amount: now.bills || null },
        { filter: { ...period, ...expense, fixed: true }, whole: now.spent },
      ],
    ],
    { subject: 'bills' }
  )
  line('Everyday spending without bills', [
    [
      'everyday',
      'now',
      { amount: now.everyday },
      { filter: { ...period, ...expense, fixed: false }, whole: now.spent },
    ],
  ])
  if (now.invested)
    line('Moved to investments, not spending', [
      ['invested', 'now', { amount: now.invested }, { filter: { ...period, types: ['invest'] } }],
    ])

  // The categories someone asks about come first, then the largest.
  const groups = spentByCategory(db, paid)
  const aboutIncome = /\b(?:income|salary|earn\w*)\b/i.test(question)
  const wanted = (cat) =>
    scope.cats?.includes(cat.id) || question.toLowerCase().includes(cat.name.toLowerCase())
  const then = before ? expenses(before.rows) : []
  const of = (rows, id) => rows.filter((row) => row.cat === id)
  /** Of every category, also of those that are not among the largest. */
  const all = db.cats.map(({ id }) => {
    const [mine, old] = [of(paid, id), total(of(then, id))]
    const everyday = total(mine.filter((row) => !row.fixed))
    return { id, amount: total(mine), everyday, count: mine.length, old, gap: total(mine) - old }
  })
  const allOf = (name) => all.map((cat) => cat[name])
  const spentGap = before ? now.spent - before.spent : 0
  ;[...groups.filter(wanted), ...groups.filter((cat) => !wanted(cat))]
    .slice(0, report ? most.inReport : most.categories)
    .forEach((cat, i) => {
      const own = of(paid, cat.id)
      const old = total(of(then, cat.id))
      const gap = cat.amount - old
      const { everyday } = all.find(({ id }) => id === cat.id) ?? {}
      const place = {
        ...placeOf('category', cat.amount, allOf('amount')),
        ...{ freePlace: placeOf('', everyday, allOf('everyday')).place, whole: now.spent },
      }
      const id = 'c' + (i + 1)
      const cats = { ...expense, cats: [cat.id] }
      line(
        cat.name,
        [
          [id, 'now', { amount: cat.amount }, { when: 'now', filter: { ...period, ...cats }, ...place }],
          [id + 'Share', 'of all spending', { percent: share(cat.amount, now.spent) }, place],
          ...(aboutIncome
            ? [[id + 'Income', 'of the income', { percent: share(cat.amount, now.earned) }]]
            : []),
          [
            id + 'Count',
            own.length === 1 ? 'entry' : 'entries',
            { count: own.length },
            { ...placeOf('count', own.length, allOf('count')), whole: paid.length },
          ],
          ...(own.length > 2
            ? [[id + 'Each', 'for one entry on average', { amount: round(cat.amount / own.length) }]]
            : []),
          ...(before
            ? [
                [
                  id + 'Before',
                  'before',
                  { amount: old },
                  {
                    ...{ when: 'before', filter: { ...earlier, ...cats } },
                    ...placeOf('before', old, allOf('old')),
                  },
                ],
                ...gapLine(id + 'Change', gap, {
                  ...placeOfChange(gap, allOf('gap')),
                  // One that goes the other way is no part of the whole change.
                  ...(gap > 0 === spentGap > 0 ? { whole: Math.abs(spentGap) } : {}),
                }),
              ]
            : []),
        ],
        { subject: cat.name.toLowerCase() }
      )
    })
  const [largest] = [...paid].sort((a, b) => b.amount - a.amount)
  if (largest)
    line('Largest single purchase', [
      [
        ...['largest', 'now', { amount: largest.amount }],
        { filter: { ids: [largest.id] }, kind: 'purchase', place: 1, whole: now.spent },
      ],
    ])
  const single = before && oneOff(paid, then, now.spent - before.spent)
  if (single)
    line('One purchase that is not usual', [
      [
        ...['single', 'now', { amount: single.amount }],
        {
          filter: { ids: [single.id] },
          ...placeOf('purchase', single.amount, [largest.amount]),
          whole: spentGap,
        },
      ],
    ])

  const days = !report && rhythm(db, lately(today))
  if (days) {
    const place = (own) => placeOf('week', own, [days.week, days.weekend])
    line('A usual day without bills', [
      ['day', 'on average', { amount: days.each }],
      ['dayWeek', 'Monday to Friday', { amount: days.week }, place(days.week)],
      ['dayWeekend', 'on a weekend day', { amount: days.weekend }, place(days.weekend)],
    ])
    line(`${days.top.name}, the day of the week that costs the most`, [
      ['dayTop', 'on average', { amount: days.top.each }, { kind: 'day', place: 1 }],
    ])
  }
  // Whole months that are over, to know what is normal.
  const months = [1, 2, 3]
    .map((n) => advance(datePart(today), -n))
    .filter((month) => month + '-01' >= db.start)
  if (!report && months.length) {
    const all = months.map((month) => kept(db, { from: month + '-01', to: lastDay(month) }))
    line(`A whole month, from the last ${months.length === 1 ? 'one' : months.length + ' months'}`, [
      ['month', 'spent on average', { amount: round(all.reduce((sum, x) => sum + x.spent, 0) / all.length) }],
      [
        'monthKept',
        'kept on average',
        { amount: round(all.reduce((sum, x) => sum + x.saved, 0) / all.length) },
      ],
    ])
  }

  const { cash } = summary(db, datePart(today) + '-01', today)
  if (!report) line('Cash', [['cash', 'today', { amount: cash }]], { subject: 'cash' })
  const plan = !report && allowance(db, today)
  if (plan)
    line('Monthly limit', [
      ['limit', 'this month', { amount: plan.budget }],
      [
        'limitLeft',
        plan.budget >= plan.spent ? 'still under it' : 'over it',
        { amount: Math.abs(plan.budget - plan.spent) },
      ],
      [
        'limitDay',
        `can be spent each day until ${plan.isShort ? 'the next salary, because there is no more money' : 'the month ends'}`,
        { amount: plan.daily },
      ],
    ])
  const next = !report && forecast(db, today)
  if (next)
    line('Before the next salary', [
      ['payday', 'days left', { count: next.days + 1 }],
      ['dueBills', 'bills still due', { amount: next.fixed + next.estimates }],
      ['dueLoans', 'loan payments still due', { amount: next.owed || null }],
      ['free', 'cash left after these and savings goals', { amount: next.left }],
    ])
  // Bills and goals are known as they are today. That is only right for a time that goes on until now.
  const isNow = !report || span.to === today
  const regular = monthlyBills(db)
  if (isNow && regular.total)
    line('Regular bills', [['regular', 'in an average month', { amount: regular.total }]], {
      subject: 'bills',
    })
  const loans = report ? [] : openLoans(db)
  if (loans.length)
    line('Borrowed money', [
      ['owed', 'still owed', { amount: loans.reduce((all, loan) => all + loan.rest, 0) }],
      ['loans', loans.length === 1 ? 'open loan' : 'open loans', { count: loans.length }],
    ])
  const goals = isNow ? (db.goals || []).filter((goal) => !goal.done).slice(0, most.goals) : []
  goals.forEach((goal, i) => {
    const steps = goalPlan(goal, today)
    line(`Savings goal ${goal.name}`, [
      [`g${i + 1}`, 'put aside', { amount: goal.saved }],
      [`g${i + 1}Target`, 'needed', { amount: goal.target }],
      [`g${i + 1}Month`, 'planned each month', { amount: goal.monthly }],
      [`g${i + 1}Parts`, 'months to go', { count: steps?.count ?? null }],
    ])
  })
  asked(question).forEach(({ about, ...figure }, i) =>
    line(`Question ${i + 1}`, [[`q${i + 1}`, about, figure]])
  )

  return {
    facts,
    lines,
    span,
    rows: now.rows.length,
    times: {
      today: label(today, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
      now:
        span.unit === 'month' && span.to === today
          ? `${span.name}, day ${Number(today.slice(8))}, not over yet`
          : span.name,
      ...(before ? { before: prior.name } : { before: 'nothing recorded' }),
    },
  }
}

module.exports = { picture }
