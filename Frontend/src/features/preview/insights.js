import { fullDate, rule } from '../../domain/bills.js'
import { dayOf, expenses, label, money, sum, summary } from '../../domain/model.js'
import { compare } from './answers.js'
import { next, pattern, start, today } from './sample.js'

// Turns three matching payments into a bill to review.
export function repeatProposal(hits) {
  const r = hits.at(-1)
  return {
    kind: 'bills',
    rows: [
      {
        ...rule(),
        name: r.note,
        amount: r.amount,
        start: dayOf(next, +r.date.slice(-2)),
        cat: r.cat,
        level: r.level,
      },
    ],
  }
}

// Things worth pointing out in the sample, most useful first.
export function findInsights(db, items, recurring) {
  const data = summary(db, start, today)
  const found = []

  const estimateFor = (row) =>
    db.bills.find(
      (bill) => bill.group === row.bill?.group && bill.template === 0 && bill.amount && row.amount > bill.amount
    )
  const electricity = db.rows.find(estimateFor)
  if (electricity) {
    const { amount } = estimateFor(electricity)
    found.push({
      id: electricity.id,
      text: `Electricity on ${label(electricity.date)} was ${money(electricity.amount - amount)} above your ${money(amount)} estimate.`,
      rows: [electricity],
    })
  }

  if (data.budget != null && data.expense && data.left <= data.budget * 0.1)
    found.push({
      id: 'budget',
      text: money(Math.abs(data.left)) + (data.left < 0 ? ' over your limit.' : ' left for the last four days.'),
      rows: expenses(data.rows),
    })

  const soon = items.filter((item) => item.due < next + '-01')
  if (soon.length && soon[0].due <= today)
    found.push({
      id: 'due',
      text: `${soon[0].b.name} was due on ${fullDate(soon[0].due)} and is still unpaid.`,
      bills: soon,
    })

  const change = compare(db).groups[0]
  if (change?.diff)
    found.push({
      id: 'change',
      text: `${change.name} is ${money(Math.abs(change.diff))} ${change.diff > 0 ? 'higher' : 'lower'} than by this day in November.`,
      rows: change.now,
      prior: change.then,
    })

  const repeat = recurring ? pattern(db) : []
  if (repeat.length)
    found.push({
      id: 'repeat',
      rows: repeat,
      text: `${repeat[0].note} came up every month from ${label(repeat[0].date)} to ${label(repeat[2].date)}.`,
    })

  if (soon.length && soon[0].due > today)
    found.push({
      id: 'upcoming',
      bills: soon,
      text: `${money(sum(soon.filter((item) => item.amount && !item.estimate)))} in known bills is still due by 31 Dec.`,
    })
  return found
}
