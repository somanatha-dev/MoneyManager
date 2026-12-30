// A few things worth pointing out, worked out on the device. Each names the entries or bills it is about, so
// that it can be checked, and has a key of its own, so that it can be dismissed for good.
import { likelyMatches, unpaid } from './bills.js'
import { rupees, say } from './evidence.js'
import { forecast } from './forecast.js'
import { spentByCategory } from './insights.js'
import { periodBefore, sameLength } from './language.js'
import { byDate, datePart, during, evenPace, expenses, firstDay, label, shift, summary, weekStart } from './model.js'
import { findRepeats } from './repeats.js'
import { words } from './suggest.js'

const rupee = 100
const day = (date) => label(date)

/**
 * The most useful first. `urgent` counts more than size. Loans, salary and unreviewed days already have a place
 * of their own on Home, so they are not repeated here.
 */
export function observe(db, today, { dismissed = [], repeats = true } = {}) {
  const month = datePart(today)
  const period = { from: month + '-01', to: today, unit: 'month' }
  const data = summary(db, period.from, today)
  const spent = expenses(data.rows)
  if (!spent.length) return []
  const found = []
  const add = (item) => !dismissed.includes(item.key) && found.push(item)

  const ahead = forecast(db, today)
  if (ahead?.gap && ahead.gap.date > today && data.cash >= 0)
    add({
      key: `gap:${ahead.gap.date}`,
      weight: 100,
      title: 'Before payday',
      text: say`Known bills and loans come to more than your cash by ${day(ahead.gap.date)}. You would be ${rupees(ahead.gap.short)} short.`,
      question: 'What is due before payday?',
    })

  // A limit is only worth a word once there is enough of the month to judge by.
  const passed = Number(today.slice(8))
  const even = data.dailyLimit ? evenPace(db, month, passed, data.dailyLimit) : null
  if (
    even != null &&
    passed - firstDay(db, month) >= 6 &&
    data.left >= 0 &&
    data.everyday > even * 1.1 &&
    data.everyday - even >= 300 * rupee
  )
    add({
      key: `pace:${month}:${Math.ceil(passed / 7)}`,
      weight: 60 + Math.min(20, ((data.everyday - even) / even) * 50),
      title: 'Your pace this month',
      text: say`Everyday spending is ${rupees(data.everyday - even)} ahead of an even pace for your limit.`,
      filter: { ...span(period), types: ['expense'], fixed: false },
      question: 'Why is my spending ahead of pace?',
    })

  for (const row of spent.filter((x) => x.bill && x.date >= shift(today, -14))) {
    const bill = db.bills.find((b) => b.id === row.bill.series)
    const earlier = db.rows
      .filter((x) => x.bill?.group === row.bill.group && x.date < row.date)
      .sort((a, b) => byDate(b.date, a.date))[0]
    const usual = bill?.variable && bill.amount ? bill.amount : earlier?.amount
    if (!usual || row.amount < usual * 1.2 || row.amount - usual < 100 * rupee) continue
    add({
      key: 'bill:' + row.id,
      weight: 55 + Math.min(20, (row.amount - usual) / (100 * rupee)),
      title: 'A larger bill',
      text: say`${row.bill.name} was ${rupees(row.amount)}, ${rupees(row.amount - usual)} more than ${bill?.variable && bill.amount ? 'you expected' : 'last time'}.`,
      filter: { ids: earlier ? [row.id, earlier.id] : [row.id] },
      question: `Why was ${row.bill.name} higher?`,
    })
  }

  const change = biggestChange(db, period)
  if (change && change.gap > 0)
    add({
      key: `change:${month}:${change.cat.id}`,
      weight: 40 + Math.min(20, change.gap / (200 * rupee)),
      title: 'Behind this change',
      text: change.single
        ? say`${change.cat.name} is ${rupees(change.gap)} higher than by this day last month. One purchase of ${rupees(change.single.amount)} explains most of it.`
        : say`${change.cat.name} is ${rupees(change.gap)} higher than by this day last month.`,
      filter: { ...span(period), types: ['expense'], cats: [change.cat.id] },
      before: { ...span(periodBefore(period)), types: ['expense'], cats: [change.cat.id] },
      question: `Why did I spend more on ${change.cat.name} this month?`,
    })

  if (repeats)
    for (const repeat of findRepeats(db, today, dismissed).slice(0, 1))
      add({
        key: repeat.key,
        weight: 35,
        title: 'Possible repeat',
        text: say`${repeat.name} came back ${every(repeat.interval)} on about the ${ordinal(repeat.anchor)}. You could schedule it.`,
        filter: { ids: repeat.rows.map((row) => row.id) },
        repeat,
      })
  return found.sort((a, b) => b.weight - a.weight).slice(0, 4)
}
const span = ({ from, to }) => ({ from, to })
const every = (interval) =>
  interval === 1 ? 'every month' : interval === 12 ? 'every year' : `every ${interval} months`
export const ordinal = (n) => n + (n > 3 && n < 21 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th')

/** The one purchase that explains at least half of a rise, if there is one. */
export function oneOff(rows, before, gap) {
  if (gap <= 0) return null
  const [largest] = [...rows].sort((a, b) => b.amount - a.amount)
  if (!largest || largest.amount < gap / 2 || largest.bill) return null
  // Something bought just as large the time before is not out of the ordinary.
  return before.some((row) => row.amount >= largest.amount * 0.7) ? null : largest
}

/** The category that moved most against the same days before, when it is enough to matter. */
function biggestChange(db, period) {
  const prior = periodBefore(period)
  if (prior.from < db.start || Number(period.to.slice(8)) < 7) return null
  const pick = ({ from, to }) => expenses(during(db.rows, from, to)).filter((row) => !row.fixed)
  const [now, then] = [pick(period), pick(prior)]
  if (!then.length) return null
  const before = new Map(spentByCategory(db, then).map((cat) => [cat.id, cat.amount]))
  const [top] = spentByCategory(db, now)
    .map((cat) => ({ cat, gap: cat.amount - (before.get(cat.id) || 0), was: before.get(cat.id) || 0 }))
    .sort((a, b) => b.gap - a.gap)
  if (!top || top.gap < 500 * rupee || top.gap < top.was * 0.2 || !sameLength(period, prior)) return null
  const own = (rows) => rows.filter((row) => row.cat === top.cat.id)
  return { ...top, single: oneOff(own(now), own(then), top.gap) }
}

/**
 * What may be missing or saved twice on one day, for the nightly review. `usual` is something bought on most
 * recent days or weekdays, and not on this one.
 */
export function dayHints(db, date, today) {
  const rows = during(db.rows, date, date)
  const spent = expenses(rows).sort((a, b) => byDate(a.time, b.time))
  const twins = spent.flatMap((row, i) =>
    spent
      .slice(i + 1)
      .filter(
        (other) =>
          other.amount === row.amount && other.cat === row.cat && words(other.note || '') === words(row.note || '')
      )
      .map((other) => [row, other])
  )
  const seen = new Set(spent.map((row) => words(row.note || '')))
  const counts = new Map()
  const recent = expenses(during(db.rows, shift(date, -28), shift(date, -1))).filter((row) => !row.bill)
  for (const row of recent) {
    const name = words(row.note || '')
    if (!name || seen.has(name)) continue
    const known = counts.get(name) || { row, days: new Set() }
    known.days.add(row.date)
    counts.set(name, known)
  }
  const weekday = (d) => (Date.parse(d) - Date.parse(weekStart(d))) / 86400000
  const usual = [...counts.values()]
    .filter(({ days: dates }) => {
      const last = [...dates]
      const lately = last.filter((d) => d >= shift(date, -7)).length
      const same = last.filter((d) => weekday(d) === weekday(date)).length
      return lately >= 5 || same >= 3
    })
    .sort((a, b) => b.days.size - a.days.size)
    .slice(0, 2)
    .map(({ row }) => row)
  const bills = unpaid(db, today).filter(
    (item) => item.due === date && item.amount && !likelyMatches(db, item, item.amount, date).length
  )
  return { twins: twins.slice(0, 2), usual, bills }
}
