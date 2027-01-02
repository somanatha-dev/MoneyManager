// Finds payments that come back like a bill: the same name, a steady number of months apart, on about the same
// day. Shopping somewhere every week is not a bill, and neither are two payments that happen to look alike.
import { rule } from './bills.js'
import { templateFor } from './billCards.js'
import { advance, byDate, datePart, dayOf, days, expenses, shift } from './model.js'
import { words } from './suggest.js'

const rhythms = [1, 2, 3, 6, 12]
const nearby = 3
const monthsBetween = (a, b) =>
  (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7))
/** The 31st and the 28th of February are the same day of the month. */
const dayGap = (a, b) => {
  const [x, y] = [a, b].map((date) => Number(date.slice(8)))
  const clamped = (date, day) => Math.min(day, days(datePart(date)))
  return Math.min(Math.abs(x - y), Math.abs(clamped(b, x) - y), Math.abs(clamped(a, y) - x))
}

export function findRepeats(db, today, dismissed = []) {
  const groups = new Map()
  for (const row of expenses(db.rows)) {
    const name = row.bill || row.date > today ? '' : words(row.note || '')
    if (!name) continue
    if (groups.has(name)) groups.get(name).push(row)
    else groups.set(name, [row])
  }
  const scheduled = db.bills.filter((b) => b.status !== 'ended').map((b) => words(b.name))
  const found = []
  for (const [name, all] of groups) {
    const key = 'repeat:' + name.replaceAll(' ', '-').slice(0, 60)
    if (all.length < 3 || dismissed.includes(key)) continue
    if (scheduled.some((bill) => bill && (bill === name || (' ' + name + ' ').includes(' ' + bill + ' ')))) continue
    const rows = all.sort((a, b) => byDate(a.date, b.date))
    // More than one in a month means ordinary shopping.
    if (new Set(rows.map((row) => datePart(row.date))).size !== rows.length) continue
    const last = rows.slice(-3)
    const gaps = [monthsBetween(last[0].date, last[1].date), monthsBetween(last[1].date, last[2].date)]
    const steady = gaps[0] === gaps[1] && rhythms.includes(gaps[0])
    if (!steady || dayGap(last[0].date, last[1].date) > nearby || dayGap(last[1].date, last[2].date) > nearby) continue
    const interval = gaps[0]
    const amounts = last.map((row) => row.amount)
    const [low, high] = [Math.min(...amounts), Math.max(...amounts)]
    if (high > low * 1.35) continue
    const latest = last[2]
    // On the 31st in January and the 28th in February, the bill is due on the 31st.
    const anchor = Math.max(...last.map((row) => Number(row.date.slice(8))))
    const next = dayOf(advance(datePart(latest.date), interval), anchor)
    // One that should have come back long ago has probably stopped.
    if (next < shift(today, -15)) continue
    found.push({
      key,
      name: latest.note,
      rows: last,
      interval,
      amount: latest.amount,
      variable: high !== low,
      next,
      anchor,
    })
  }
  return found.sort((a, b) => b.amount / b.interval - a.amount / a.interval)
}

/** A bill to check, made from payments that repeat. The payments themselves stay as they are. */
export function billFrom({ name, rows, interval, amount, variable, next, anchor }) {
  const latest = rows.at(-1)
  const template = templateFor(name)
  return {
    ...rule(template),
    name,
    interval,
    amount,
    variable,
    start: next,
    ...(anchor !== Number(next.slice(8)) && { anchor }),
    cat: latest.cat,
    level: latest.level,
  }
}
