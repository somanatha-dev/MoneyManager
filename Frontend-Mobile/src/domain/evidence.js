// An answer never carries copies of entries. It says which ones it means, and the app looks them up.
// Its texts keep amounts apart from words, so that hiding amounts always hides all of them.
import { mask, money, newest } from './model.js'

/** The entries a filter means, newest first. "over" leaves out the exact amount, "atLeast" includes it. */
export function evidence(db, f) {
  const text = f.text?.toLowerCase()
  const ids = f.ids && new Set(f.ids)
  const name = (id) => db.cats.find((cat) => cat.id === id)?.name || ''
  return db.rows
    .filter(
      (row) =>
        (!f.from || row.date >= f.from) &&
        (!f.to || row.date <= f.to) &&
        (!f.types?.length || f.types.includes(row.type)) &&
        (!f.cats?.length || f.cats.includes(row.cat)) &&
        (f.level == null || row.level === f.level) &&
        (f.fixed == null || !!row.fixed === f.fixed) &&
        (f.over == null || row.amount > f.over) &&
        (f.atLeast == null || row.amount >= f.atLeast) &&
        (f.under == null || row.amount < f.under) &&
        (f.atMost == null || row.amount <= f.atMost) &&
        (!ids || ids.has(row.id)) &&
        (!text || [row.note, row.bill?.name, name(row.cat)].join(' ').toLowerCase().includes(text))
    )
    .sort(newest)
}

/** say`Spending was ${rupees(100)} more.` becomes parts: words, and amounts on their own. */
export const rupees = (amount, sign = false) => ({ money: amount, ...(sign && { sign }) })
export function say(strings, ...values) {
  const parts = []
  const add = (part) => {
    if (part === '' || part == null || part === false) return
    if (Array.isArray(part)) part.forEach(add)
    else if (typeof part === 'object') parts.push(part)
    else if (typeof parts.at(-1) === 'string') parts.push(parts.pop() + part)
    else parts.push(String(part))
  }
  strings.forEach((text, i) => {
    add(text)
    if (i < values.length) add(values[i])
  })
  return parts
}
const shown = (part, hidden) =>
  typeof part === 'string' ? part : hidden ? mask : (part.sign && part.money > 0 ? '+' : '') + money(part.money)
/** Parts as one text, with amounts written out or covered. */
export const plain = (parts, hidden = false) =>
  typeof parts === 'string' ? parts : (parts || []).map((part) => shown(part, hidden)).join('')
