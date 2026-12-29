// The filters of Activity. The assistant describes the same entries in its own way, so this turns one into the other.
import { nameSpan, readFilter } from './language.js'
import { datePart, earlier, lastDay, levels, money, names } from './model.js'

/** Nothing is filtered. */
export const initialFilters = { q: '', bill: '', type: '', cat: '', level: '', from: '', to: '' }
/** These have no field on the page. They only show as buttons that remove them. */
const extra = ['cats', 'over', 'atLeast', 'under', 'atMost', 'fixed']

/** The filters of Activity for what an answer was about, or null when it means entries one by one. */
export function asFilters({ from = '', to = '', types = [], cats = [], level, text = '', ids, ...rest }) {
  if (ids || types.length > 1) return null
  const own = Object.fromEntries(extra.filter((key) => rest[key] != null).map((key) => [key, rest[key]]))
  return {
    ...initialFilters,
    ...{ from, to, q: text, type: types[0] || '' },
    ...(cats.length === 1 ? { cat: cats[0] } : cats.length ? { cats } : {}),
    ...(level != null && { level }),
    ...own,
  }
}

/** What a question about the entries on Activity is about. Searched words find more than notes, so these go by id. */
export function asScope(filters, rows, { from, to }) {
  const { q, bill, type, cat, cats, level, ...rest } = filters
  const words = q.trim()
  const own = Object.fromEntries(extra.filter((key) => rest[key] != null).map((key) => [key, rest[key]]))
  const scope = {
    ...{ from, to },
    ...own,
    ...(type && { types: [type] }),
    ...(cat || cats ? { cats: cats || [cat] } : {}),
    ...(level !== '' && level != null && { level: Number(level) }),
  }
  return bill || words ? { ...scope, ids: rows.slice(0, 300).map((row) => row.id) } : scope
}

const limits = { over: 'Over', atLeast: 'At least', under: 'Under', atMost: 'At most' }
/** Every filter that is on, in words, with the names to clear when it is removed. */
export function filterChips(filters, db, today) {
  const { q, bill, type, cat, cats, level, from, to, fixed } = filters
  const chips = []
  const add = (label, ...drop) => chips.push({ label, drop })
  const name = (id) => db.cats.find((item) => item.id === id)?.name
  if (from || to) add(nameSpan(from || db.start, to || today, today), 'from', 'to')
  if (cat) add(name(cat) || 'Category', 'cat')
  if (cats?.length) add(cats.map(name).filter(Boolean).join(', '), 'cats')
  // Only expenses have a category, so that needs no saying.
  if (type && !(type === 'expense' && (cat || cats?.length))) add(names[type], 'type')
  if (level !== '' && level != null) add(levels[level], 'level')
  if (fixed != null) add(fixed ? 'Bills' : 'Everyday', 'fixed')
  if (bill) add(db.bills.find((b) => b.group === bill)?.name || 'Bill', 'bill')
  if (q.trim()) add(`“${q.trim()}”`, 'q')
  for (const [key, label] of Object.entries(limits))
    if (filters[key] != null) add(label + ' ' + money(filters[key]), key)
  return chips
}
/**
 * A typed search that is a sentence, like "dining over 500 last month", as `{ filters, chips }`. Null when it only
 * has words to look for, or the name of one category, because the search finds those by itself.
 */
export function searchFor(db, text, today) {
  const found = readFilter(db, text, today)
  if (!found) return null
  const spending = found.cats.length > 0 || found.level != null
  const filters = asFilters({ ...found, types: spending ? ['expense'] : [] })
  const chips = filterChips(filters, db, today).filter(({ drop }) => drop[0] !== 'type')
  return chips.length > 1 || (chips.length && chips[0].drop[0] !== 'cat') ? { filters, chips } : null
}

/**
 * The month that Activity has to be on for these filters, or null when any will do. A whole month, or this month
 * so far, needs no dates of its own.
 */
export function placeOf(filters, today) {
  const { from, to } = filters
  if (!from || !to) return { month: null, filters }
  const month = datePart(to)
  const whole = from === month + '-01' && to === earlier(today, lastDay(month))
  return { month, filters: whole ? { ...filters, from: '', to: '' } : filters }
}
export function clearFilters(filters, drop) {
  const next = { ...filters }
  for (const key of drop) {
    if (key in initialFilters) next[key] = ''
    else delete next[key]
  }
  return next
}
