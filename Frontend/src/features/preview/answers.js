import {
  datePart,
  during,
  expenses,
  money,
  sum,
  summary,
  unreviewedDates,
  advance,
  lastDay,
} from '../../domain/model.js'
import { fullDate } from '../../domain/bills.js'
import { bounds, dueNext, today, start, numbers, month } from './sample.js'

export const examples = [
  'Why does the chart show less?',
  'Why did I spend more this month?',
  'How much did I spend on food this month?',
  'Which bills are due next week?',
  'Show restaurant expenses above ₹500.',
  'I want ₹80,000 for a laptop and can save ₹5,000 monthly.',
  'Can I buy a ₹5,000 smartwatch before payday?',
  "Help me plan next month's budget.",
  'How do I create a recurring bill?',
  'Wi-Fi ₹799 every month on the 29th, electricity around ₹1,200 every two months, and LPG every three months.',
  'I earn ₹40,000 a month, pay ₹9,500 rent, spend about ₹6,000 on food, pay ₹799 for Wi-Fi and want to save ₹10,000.',
  '₹850 groceries yesterday and ₹120 auto today',
]
export const dates = (a, b) => (a === b ? fullDate(a) : fullDate(a) + ' – ' + fullDate(b))
export const metric = (name, value, rows) => ({ name, value, rows })
const total = (name, rows) => metric(name, sum(rows), rows)
const foodIds = ['food', 'fruit', 'veg', 'grocery', 'lunch']
const delta = (n) => (n > 0 ? 'up ' + money(n) : n < 0 ? 'down ' + money(-n) : 'unchanged')
function scope(db, from, to) {
  const missed = unreviewedDates(db, from, to).length
  return (
    (from < db.start ? 'Partial coverage. ' : '') +
    (missed ? missed + ' day' + (missed === 1 ? '' : 's') + ' not reviewed. ' : '')
  )
}
export function compare(db, date = today, review = false, goals = []) {
  const { from, to, prior, until } = bounds(date)
  const data = summary(db, from, to),
    rows = expenses(data.rows),
    before = expenses(during(db.rows, prior, until))
  const change = sum(rows) - sum(before)
  const groups = db.cats
    .map((c) => {
      const a = rows.filter((r) => r.cat === c.id),
        b = before.filter((r) => r.cat === c.id)
      return { name: c.name, now: a, then: b, diff: sum(a) - sum(b) }
    })
    .filter((x) => x.now.length || x.then.length)
    .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff))
  const span = dates(from, to),
    prev = dates(prior, until)
  const available = prior >= db.start && during(db.rows, prior, until).length > 0
  const main = groups.filter((g) => change * g.diff > 0)[0]
  const text = review
    ? 'Recorded spending was ' +
      money(sum(rows)) +
      (data.budget == null
        ? ' with no limit set.'
        : data.left < 0
          ? ', ' + money(-data.left) + ' above budget.'
          : ', leaving ' + money(data.left) + ' of your budget.')
    : !rows.length
      ? 'No expenses recorded in this period.'
      : !available
        ? 'There isn’t enough history to compare these periods.'
        : 'Spending was ' +
          delta(change) +
          '.' +
          (main
            ? ' The biggest contributor was ' + main.name.toLowerCase() + ' (' + delta(main.diff) + ').'
            : '')
  const metrics = [total('Expenses · ' + span, rows)]
  if (available) metrics.push(total('Expenses · ' + prev, before))
  if (review) {
    const income = data.rows.filter((r) => ['salary', 'income'].includes(r.type))
    metrics.push(
      total('Income received', income),
      total(
        'Paid bills within expenses',
        rows.filter((r) => r.fixed)
      ),
      total(
        'Investments',
        data.rows.filter((r) => r.type === 'invest')
      )
    )
    if (income.length) metrics.push(metric('Income less expenses', sum(income) - sum(rows)))
    if (goals.length)
      goals.forEach((g) => metrics.push(metric(g.title + ' · saved of ' + money(g.target), g.saved)))
  }
  return {
    text,
    metrics,
    groups: available ? groups : [],
    source:
      span +
      ' vs ' +
      prev +
      '. ' +
      (to !== lastDay(datePart(to)) ? 'Month to date. ' : '') +
      (to.slice(-2) !== until.slice(-2) ? 'Shorter prior month. ' : '') +
      (scope(db, from, to) ? 'Current period · ' + scope(db, from, to) : '') +
      (available && scope(db, prior, until) ? 'Prior period · ' + scope(db, prior, until) : '') +
      (!available ? 'No complete prior comparison. ' : '') +
      (review
        ? 'Borrowing, principal repayments and transfers are separate from income less expenses. ' +
          (!data.income && !data.salary ? 'No income recorded. ' : '')
        : ''),
    follow: [examples[2], examples[3]],
  }
}
export function respond(db, input, topic = {}, context = null, goals = []) {
  const s = input.trim().toLowerCase(),
    n = numbers(s)
  const proposal = (kind, text, values = {}) => ({
    text,
    proposal: { kind, input, ...values },
    source: 'Sample plan · no change until you confirm.',
  })
  if (/simulate error|test error|fail reply/.test(s))
    return { error: true, text: 'Sample connection interrupted. Retry for a monthly review.' }
  if (/how (do|can)|how to/.test(s) && /bill|recurring/.test(s))
    return {
      text: 'On Home choose Add bill, or open Plan → Bills → Add bill. Pick the bill, set its first due date and repeat interval, then save the schedule. Record payment separately when paid.',
      action: 'addBill',
    }
  if (/i earn|set up|setup/.test(s))
    return proposal('setup', 'Check the monthly amounts. These are plans, not payments or opening cash.')
  if (/wi[ -]?fi|lpg|electric/.test(s) && /weekly|fortnightly|daily|weeks?\b/.test(s))
    return {
      text: 'This preview supports calendar months, one-time bills and refills. Try a monthly schedule.',
      follow: [examples[9]],
    }
  if (/wi[ -]?fi|lpg|electric/.test(s) && /every|schedule|monthly|refill|annual|yearly|once/.test(s))
    return proposal('bills', 'Review each schedule. Missing first dates need your input.')
  if (
    /paid |received |grocer|log |add expense/.test(s) &&
    !s.includes('how much') &&
    !s.includes('bills')
  )
    return proposal('entries', 'Check the dates and categories before adding these entries.')
  if (/buy|afford|purchase|project|before payday|smartwatch/.test(s))
    return proposal('purchase', 'Check your cash after commitments before the next payday.', {
      amount: n[0] || '',
    })
  if (/laptop|goal|save |saving/.test(s))
    return proposal(
      'goal',
      'Start at zero. Adjust the monthly contribution to see when you could reach the target.',
      {
        target: n[0] || '',
        payment: n[1] || '',
        title: s.includes('laptop') ? 'Laptop' : 'Savings goal',
      }
    )
  if (/budget/.test(s) && /plan|next|help/.test(s))
    return proposal('budget', 'Adjust next month’s expense limit and bill reserve together.')
  if (/monthly review|review my month|month in review/.test(s))
    return compare(db, context?.to || today, true, goals)
  if (/bills? (are )?due|next week|upcoming/.test(s)) {
    const { from, to, items } = dueNext(db)
    return {
      text: items.length
        ? items.length + ' bill' + (items.length === 1 ? ' is' : 's are') + ' due next week.'
        : 'No bills scheduled next week.',
      bills: items,
      source:
        dates(from, to) +
        ' · Unpaid schedules. ' +
        items.filter((i) => i.amount == null).length +
        ' amounts pending.',
      metrics: [
        metric('Fixed subtotal', sum(items.filter((i) => !i.estimate && i.amount))),
        metric('Estimates', sum(items.filter((i) => i.estimate && i.amount))),
      ],
      follow: [examples[8]],
    }
  }
  if (
    /food|restaurant|dining|last month|previous month|this month/.test(s) &&
    !/why|compar|increase|more(?! than)|less|chart|pace/.test(s)
  ) {
    const last =
      /last month|previous month/.test(s) ||
      (/only|what about/.test(s) && !s.includes('this month') && topic.last)
    const dining = /restaurant|dining/.test(s) || (!s.includes('food') && topic.dining)
    const food = dining || s.includes('food') || topic.food
    const above = /above|over|more than/.test(s)
      ? Math.round(Number(n[0] || 0) * 100)
      : /only|what about/.test(s)
        ? topic.above || 0
        : 0
    const from = last ? advance(month, -1) + '-01' : start,
      to = last ? lastDay(advance(month, -1)) : today
    const rows = expenses(during(db.rows, from, to)).filter(
      (r) => (dining ? r.cat === 'food' : !food || foodIds.includes(r.cat)) && r.amount > above
    )
    const name = dining ? 'Restaurants (Dining)' : food ? 'Food' : 'All expenses'
    return {
      topic: { last, dining, food, above },
      text: rows.length
        ? money(sum(rows)) +
          ' across ' +
          rows.length +
          ' recorded expense' +
          (rows.length === 1 ? '' : 's') +
          '.'
        : 'No matching expenses.',
      metrics: [total(name, rows)],
      source:
        dates(from, to) +
        (last ? ' · Full previous month' : ' · Month to date') +
        ' · ' +
        name +
        (above ? ' · strictly above ' + money(above) : '') +
        '. ' +
        (food && !dining ? 'Includes dining, lunch, groceries, vegetables and fruit. ' : '') +
        scope(db, from, to),
      follow: last ? ['Only restaurants.'] : ['What about last month?'],
    }
  }
  if (
    /(?:chart|pace).*(?:less|lower|different|gap|smaller)|why.*(?:chart|pace)|gap|excluded|everyday|difference|less.*chart/.test(
      s
    ) ||
    (context?.pace && /explain|trend/.test(s))
  ) {
    const { from = start, to = today } = context?.pace ? context : {}
    const data = summary(db, from, to)
    const rows = expenses(data.rows),
      fixed = rows.filter((r) => r.fixed)
    return {
      text:
        'The pace chart counts ' +
        money(data.everyday) +
        ' in everyday spending. ' +
        money(data.expense) +
        ' in expenses includes ' +
        money(data.fixed) +
        ' in paid bills that the chart excludes.',
      metrics: [
        total('Paid bills', fixed),
        total(
          'Everyday expenses',
          rows.filter((r) => !r.fixed)
        ),
        ...(context?.point
          ? [
              total(
                'Everyday on ' + fullDate(context.point),
                rows.filter((r) => !r.fixed && r.date === context.point)
              ),
            ]
          : []),
      ],
      source:
        dates(from, to) +
        ' · Unpaid schedules have no effect.' +
        (context?.point ? ' Selected ' + fullDate(context.point) + '.' : ''),
      follow: [examples[1]],
    }
  }
  if (context && /explain|selection|these|trend|point|filter|here/.test(s)) {
    const rows = db.rows.filter((r) => context.ids.includes(r.id))
    if (context.previousIds) {
      const prior = db.rows.filter((r) => context.previousIds.includes(r.id))
      return {
        text: 'For this category, spending was ' + delta(sum(rows) - sum(prior)) + '.',
        metrics: [total('1–27 December', rows), total('1–27 November', prior)],
        source: context.title,
        follow: [examples[1]],
      }
    }
    if (context.bills) {
      return {
        text: 'Unpaid schedules are projected costs. They only count as spending once a payment is recorded.',
        bills: context.bills,
        source: context.title,
        follow: [examples[3]],
      }
    }
    if (context.observation === 'repeat')
      return {
        text: 'These entries match by name, amount and day of the month. Scheduling a future bill would leave previous payments unchanged.',
        metrics: [total('Matching payments', rows)],
        source: context.title,
        follow: [examples[8]],
      }
    const metrics = [...new Set(rows.map((r) => r.type))].map((t) =>
      total(
        {
          salary: 'Salary received',
          income: 'Other income',
          borrow: 'Borrowed',
          expense: 'Expenses',
          repay: 'Repaid',
          invest: 'Investment transfers',
        }[t] || t,
        rows.filter((r) => r.type === t)
      )
    )
    return {
      text: rows.length
        ? rows.length +
          ' matching entries. ' +
          (expenses(rows).length
            ? money(sum(expenses(rows))) + ' in recorded expenses.'
            : 'No expenses in this selection.')
        : 'No matching entries for this selection.',
      source: context.title,
      metrics,
      follow: [examples[1]],
    }
  }
  if (
    /why.*(spend|spent|more|less)|compar|spent more|spending (change|trend|increase|rise)|increase.*spend/.test(
      s
    )
  )
    return compare(db, today, false)
  return {
    text:
      s.length < 6
        ? 'What would you like to check? Include a category, amount or time period.'
        : 'This local preview understands spending, bills, entries and planning. It cannot access accounts or transfer money.',
    follow: [examples[0], examples[4], examples[5]],
  }
}
