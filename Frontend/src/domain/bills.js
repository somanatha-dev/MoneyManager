import { label, advance, changeEntry, datePart, dayOf, lastDay, shift, sum, uid, byDate } from './model.js'

export const templates = [
  'Electricity',
  'Wi-Fi',
  'LPG cylinder',
  'Rent',
  'Water',
  'Mobile',
  'Subscription',
  'Custom',
]
export const billIcons = ['bolt', 'wifi', 'gas', 'home', 'drop', 'phone', 'layers', 'calendar']
export function rule(template = 7) {
  const id = uid()
  return {
    id,
    group: id,
    name: template === 7 ? '' : templates[template],
    template,
    interval: template === 2 ? null : 1,
    variable: [0, 2, 4].includes(template),
    amount: null,
    level: 0,
    lead: 2,
    changes: {},
    status: 'active',
  }
}
export const cadence = (n) =>
  n === null ? 'When I refill' : n === 0 ? 'Once' : n === 1 ? 'Monthly' : 'Every ' + n + ' months'
export function relative(day, today) {
  const delta = Math.round((Date.parse(day) - Date.parse(today)) / 86400000)
  return delta === 0
    ? 'Today'
    : delta === 1
      ? 'Tomorrow'
      : delta < 0
        ? Math.abs(delta) + ' day' + (delta === -1 ? '' : 's') + ' overdue'
        : 'In ' + delta + ' days'
}
export function validDate(day) {
  return (
    /^\d{4}-\d\d-\d\d$/.test(day) &&
    day >= '1000-01-01' &&
    day <= '9998-12-31' &&
    Number.isFinite(Date.parse(day)) &&
    shift(day, 0) === day
  )
}
// Clamp each slot from the original anchor. Never add months to a clamped date.
export function slot(b, i) {
  if (!validDate(b.start) || b.interval === null || (i && !b.interval)) return null
  if (+b.start.slice(0, 4) + Math.floor((+b.start.slice(5, 7) - 1 + i * b.interval) / 12) > 9998)
    return null
  const day = dayOf(advance(datePart(b.start), i * b.interval), b.anchor || +b.start.slice(-2))
  return b.end && day > b.end ? null : day
}
function occurrence(b, original) {
  const delta = b.changes[original] || {}
  return {
    b,
    original,
    key: b.id + ':' + original,
    due: delta.due || original,
    amount: delta.amount ?? b.amount,
    estimate: b.variable && !delta.amount,
  }
}
export function unpaid(db, today) {
  const paid = new Set(db.rows.map((r) => r.bill?.key))
  const items = []
  for (const b of db.bills) {
    const seen = new Set()
    const include = (day) => {
      if (seen.has(day) || b.changes[day]?.skip) return false
      seen.add(day)
      const item = occurrence(b, day)
      if (paid.has(item.key)) return false
      items.push(item)
      return item.due >= today
    }
    if (b.status === 'active') {
      for (let i = 0, ahead = 0; ahead < 3; i++) {
        const day = slot(b, i)
        if (!day) break
        if (include(day) && day >= today) ahead++
      }
    }
    // Include detached invoices, including a deleted payment on an old rule.
    for (const day of Object.keys(b.changes)) include(day)
  }
  return items.sort((a, b) => byDate(a.due, b.due) || byDate(a.original, b.original))
}
const replaceBill = (db, b) => ({ ...db, bills: db.bills.map((t) => (t.id === b.id ? b : t)) })
export function amend(db, item, patch) {
  const { b, original } = item
  return replaceBill(db, {
    ...b,
    changes: { ...b.changes, [original]: { ...b.changes[original], ...patch } },
  })
}
// Snapshot outstanding slots before retiring a rule. A successor shares history, never slot ids.
export function retire(db, b, today, status = 'ended', cutoff = '') {
  const changes = {}
  for (const item of unpaid(db, today)) {
    if (
      item.b.id === b.id &&
      (cutoff ? item.original < cutoff : item.due <= today || item.original <= today)
    )
      changes[item.original] = b.changes[item.original] || {}
  }
  for (const r of db.rows)
    if (r.bill?.series === b.id && r.bill.original)
      changes[r.bill.original] = b.changes[r.bill.original] || {}
  return replaceBill(db, { ...b, status, changes })
}
export function successor(db, b, today, patch, cutoff) {
  const next = retire(db, b, today, 'ended', cutoff)
  const updated = { ...b, ...patch, id: uid(), status: 'active', changes: {} }
  // A prior rule can retain an outstanding date or a payment made early.
  const taken = new Set([
    ...db.rows.filter((r) => r.bill?.group === b.group).map((r) => r.bill.original),
    ...unpaid(next, today)
      .filter((item) => item.b.group === b.group)
      .map((item) => item.original),
  ])
  for (const original of taken) {
    if (!original || !updated.start || original < updated.start) continue
    const months =
      (+original.slice(0, 4) - Number(updated.start.slice(0, 4))) * 12 +
      Number(original.slice(5, 7)) -
      Number(updated.start.slice(5, 7))
    const index = updated.interval ? months / updated.interval : 0
    if (Number.isInteger(index) && slot(updated, index) === original)
      updated.changes[original] = { skip: true }
  }
  return { ...next, bills: [...next.bills, updated] }
}
export function likelyMatches(db, item, amount, date) {
  return db.rows.filter(
    (r) =>
      r.type === 'expense' &&
      !r.bill &&
      (r.amount === amount ||
        r.cat === item.b.cat ||
        r.note?.toLowerCase().includes(item.b.name.toLowerCase())) &&
      Math.abs(Date.parse(r.date) - Date.parse(date)) <= 7 * 86400000
  )
}
export function recordBill(db, item, fields, today, existingId) {
  const { b, due, original } = item
  const existing = db.rows.find((r) => r.id === existingId)
  if (existingId && (!existing || existing.type !== 'expense' || existing.bill))
    throw Error('Choose an unlinked expense.')
  const refill = b.interval === null
  const live = db.bills.find((t) => t.id === b.id)
  if (!live || (refill ? live.status !== 'active' : !unpaid(db, today).some((t) => t.key === item.key)))
    throw Error('This bill changed or is already paid. Reopen it to check.')
  const key = refill ? b.id + ':' + uid() : item.key
  const row = {
    id: uid(),
    type: 'expense',
    note: b.name,
    ...fields,
    ...existing,
    fixed: true,
    bill: { key, series: b.id, group: b.group, name: b.name, original, due },
  }
  if (!validDate(row.date) || row.date > today) throw Error('Use a valid payment date up to today.')
  if (!row.cat) {
    const name = b.template === 7 ? b.name : templates[b.template]
    const category = db.cats.find((c) => !c.archived && c.name.toLowerCase() === name.toLowerCase())
    row.cat = category?.id || uid()
    if (!category) db = { ...db, cats: [...db.cats, { id: row.cat, name, level: b.level, fixed: true }] }
  }
  return changeEntry(db, row)
}

/** "January", and "January 2028" when that is not this year. */
export const monthName = (month, today) =>
  label(month, { month: 'long', ...(month.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }) })
/** A list that is in the order of its days, in parts: `[{ month, list }]`. */
export function byMonth(list, dayOf) {
  const parts = []
  for (const item of list) {
    const month = datePart(dayOf(item))
    if (parts.at(-1)?.month !== month) parts.push({ month, list: [] })
    parts.at(-1).list.push(item)
  }
  return parts
}
/**
 * What has to be paid, month by month: `[{ month, list, total, about }]`. Payday stands between the bills,
 * in front of those of its own day, and has no item. `about` is true when not every price is known for sure.
 */
export function agenda(items, payday) {
  const list = items.map((item) => ({ day: item.due, item }))
  if (payday && list.length) {
    const at = list.findIndex(({ day }) => day >= payday)
    list.splice(at < 0 ? list.length : at, 0, { day: payday, item: null })
  }
  return byMonth(list, ({ day }) => day).map((part) => {
    const bills = part.list.flatMap(({ item }) => item ?? [])
    return { ...part, total: sum(bills), about: bills.some((item) => item.estimate || !item.amount) }
  })
}
/** How far ahead the next bills are shown: whole months, so that what a month costs belongs to what is below it. */
export const agendaEnd = (today) => lastDay(datePart(shift(today, 40)))
export const fullDate = (day) => label(day, { day: 'numeric', month: 'short', year: 'numeric' })
