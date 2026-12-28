import {
  advance,
  changeEntry,
  datePart,
  dayOf,
  demoDate,
  effective,
  expenses,
  fresh,
  lastDay,
  outstanding,
  parseAmount,
  sample,
  shift,
  sum,
  toInput,
  uid,
  weekStart,
} from '../../domain/model.js'
import { demoBills, likelyMatches, recordBill, rule, unpaid, validDate } from '../../domain/bills.js'
import { migrateLedger } from '../../domain/storage.js'

export const today = demoDate,
  month = datePart(today)
export const start = month + '-01',
  next = advance(month, 1)
export const scenarios = [
  'December',
  'No schedules',
  'Start empty',
  'Tight budget',
  'No budget',
  'Overdue',
]
export function fixture(scenario = scenarios[0]) {
  const empty = scenario === 'Start empty'
  const db = migrateLedger(empty ? fresh(today) : sample())
  db.cats.push(
    { id: 'grocery', name: 'Groceries', level: 0 },
    { id: 'health', name: 'Health & Fitness', level: 0 },
    { id: 'lunch', name: 'Lunch', level: 0, pinned: true }
  )
  if (empty) return db
  // One earlier purchase and a split November market receipt provide evidence
  // for the December Fruit box without changing November or December totals.
  db.start = '2026-10-08'
  db.rows.push({
    id: 'october',
    type: 'income',
    note: 'Market refund',
    date: '2026-10-08',
    amount: 36000,
    time: '08:00',
  })
  const fruit = db.rows.find((r) => r.note === 'Fruit box')
  db.rows.find((r) => r.id === 'p6').amount -= fruit.amount
  db.rows.push(
    { ...fruit, id: 'box10', date: '2026-10-08' },
    { ...fruit, id: 'box11', date: '2026-11-08', cat: 'veg' }
  )
  db.bills = scenario === 'No schedules' ? [] : demoBills()
  if (scenario === 'Tight budget') db.plans[0].budget = 2120000
  if (scenario === 'No budget') db.plans = []
  if (scenario === 'Overdue') db.bills[0].start = '2026-12-24'
  return db
}
export function pattern(db) {
  const rows = expenses(db.rows).filter((r) => !r.bill && r.note?.trim())
  for (const r of rows) {
    const hits = rows
      .filter(
        (x) =>
          x.note === r.note &&
          x.amount === r.amount &&
          Math.abs(+x.date.slice(-2) - Number(r.date.slice(-2))) <= 2
      )
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-3)
    if (
      hits.length === 3 &&
      hits.every((x, i) => datePart(x.date) === advance(month, i - 2)) &&
      !db.bills.some((b) => b.name.toLowerCase() === r.note.toLowerCase())
    )
      return hits
  }
  return []
}
export function bounds(date = today, full = false) {
  const m = datePart(date),
    prev = advance(m, -1)
  return {
    from: m + '-01',
    to: date,
    prior: prev + '-01',
    until: full ? lastDay(prev) : dayOf(prev, +date.slice(-2)),
  }
}
export function projection(db, cash, cost, saving) {
  const rate = effective(db.rates, month)
  const payday = rate.payday
    ? dayOf(dayOf(month, rate.payday) > today ? month : next, rate.payday)
    : null
  if (!payday) return null
  const bills = unpaid(db, today).filter((t) => t.due < payday)
  const fixed = sum(bills.filter((i) => !i.estimate && i.amount)),
    estimates = sum(bills.filter((i) => i.estimate && i.amount))
  const loan = db.rows
    .filter((r) => r.type === 'borrow' && r.due && r.due < payday)
    .reduce((a, r) => a + outstanding(db, r), 0)
  return {
    payday,
    bills,
    fixed,
    estimates,
    loan,
    pending: bills.filter((i) => i.amount == null).length,
    left: cash - cost - saving - fixed - estimates - loan,
  }
}
export function dueNext(db) {
  const from = shift(weekStart(today), 7),
    to = shift(from, 6)
  return { from, to, items: unpaid(db, today).filter((i) => i.due >= from && i.due <= to) }
}
export const keyword = (s) =>
  s
    .toLowerCase()
    .replace(/₹?\s*\d[\d,.]*/g, '')
    .replace(/[^a-z]+/g, ' ')
    .trim()
export function suggestion(note, db, preferences) {
  const key = keyword(note)
  if (!key) return null
  const cats = db.cats.filter((c) => !c.archived)
  const saved = Object.entries(preferences)
    .sort(([a], [b]) => b.length - a.length)
    .find(([k, id]) => (' ' + key + ' ').includes(' ' + k + ' ') && cats.some((c) => c.id === id))
  if (saved) return { cat: saved[1], source: 'Remembered for ' + saved[0] }
  if (/\bamazon\b/.test(key)) return { source: 'Amazon sells many things. Choose what you bought.' }
  const category = cats.find((c) => (' ' + key + ' ').includes(' ' + keyword(c.name) + ' '))
  const match = [
    [/whey protein/, 'grocery'],
    [/grocer|bigbasket|market/, 'grocery'],
    [/rent/, 'house'],
    [/uber|auto|cab|metro/, 'car'],
    [/cafe|restaurant|dinner|lunch|swiggy/, 'food'],
    [/workout|pharmacy|gym/, 'health'],
  ].find(([re]) => re.test(key))
  const cat = category || cats.find((c) => c.id === match?.[1])
  if (cat) return { cat: cat.id, source: 'Keyword match' }
  if (/smoothie|shake|snack/.test(key) && cats.some((c) => c.id === 'food'))
    return { cat: 'food', source: 'Sample suggestion' }
  return { source: 'No clear match. Choose a category.' }
}
export const numbers = (s) =>
  [...s.matchAll(/(?:₹|rs\.?\s*)?\s*\d[\d,]*(?:\.\d{1,2})?/gi)].map((m) => m[0].replace(/[^\d.]/g, ''))
export function readEntries(text, db, rules) {
  return text
    .split(/\s+and\s+|[;\n]+/i)
    .filter((s) => s.trim())
    .map((s) => {
      const type = /salary/i.test(s) ? 'salary' : /income|received/i.test(s) ? 'income' : 'expense'
      const match = s.match(/₹?\s*\d[\d,]*(?:\.\d{1,2})?/)
      const note = s
        .replace(match?.[0] || '', ' ')
        .replace(/\b(yesterday|today|of|paid|received|for)\b/gi, ' ')
        .trim()
      const hint = suggestion(note, db, rules)
      return {
        key: uid(),
        type,
        note,
        raw: numbers(s)[0] || '',
        date: /yesterday/i.test(s) ? shift(today, -1) : today,
        cat: hint?.cat || '',
        level: '',
        link:
          /wi[ -]?fi/i.test(note) && db.bills.some((b) => b.template === 1 && b.status === 'active')
            ? true
            : null,
      }
    })
}
export function matchBill(row, db) {
  if (row.type !== 'expense') return
  return unpaid(db, today).find(
    (i) =>
      (i.b.template === 1 && /wi[ -]?fi/i.test(row.note)) ||
      (i.b.template === 0 && /electric/i.test(row.note)) ||
      (keyword(i.b.name) && keyword(row.note).includes(keyword(i.b.name)))
  )
}
export function matches(row, records) {
  return records.filter(
    (r) =>
      r.type === row.type &&
      r.date === row.date &&
      r.amount === parseAmount(row.raw) &&
      (r.type !== 'expense' ||
        r.cat === row.cat ||
        keyword(r.note || '') === keyword(row.note) ||
        (r.bill && /wi[ -]?fi/i.test(row.note) && /wi[ -]?fi/i.test(r.bill.name)))
  )
}
export function candidates(row, db, item) {
  if (!item || !row.link) return []
  const amount = parseAmount(row.raw)
  return likelyMatches(db, item, amount, row.date).filter(
    (r) => r.amount === amount && r.date === row.date
  )
}
export function batch(db, rows, allow = false) {
  let result = db
  for (const row of rows) {
    const amount = parseAmount(row.raw)
    if (!amount || !validDate(row.date) || row.date > today)
      throw Error('Check the amount and date on each row.')
    const expense = row.type === 'expense',
      item = matchBill(row, db)
    if (item && row.link == null) throw Error('Choose whether to link the payment.')
    const link = item && row.link
    const existing = link && candidates(row, result, item).find((r) => r.id === row.existingId)
    if (row.existingId && !existing) throw Error('Check the expense to link. It may have changed.')
    if (link && matches(row, result.rows).some((r) => r.bill?.group === item.b.group))
      throw Error('This payment is already linked. Check Paid in Bills.')
    if (existing) {
      result = recordBill(result, item, {}, today, existing.id)
      continue
    }
    if (link && candidates(row, result, item).length && !row.createNew)
      throw Error('Review the matching expense before adding a payment.')
    if (
      expense &&
      ((!link && !result.cats.some((c) => c.id === row.cat && !c.archived)) || row.level === '')
    )
      throw Error('Choose a category and priority for each expense.')
    if (!allow && matches(row, result.rows).length && !row.createNew)
      throw Error('Possible duplicate. Check the matching date and amount.')
    if (expense && row.link && !item) throw Error('This bill is unavailable. Review the link.')
    const fields = {
      date: row.date,
      time: '21:30',
      amount,
      note: row.note.trim(),
      ...(expense
        ? { cat: row.cat, level: +row.level, fixed: !!result.cats.find((c) => c.id === row.cat)?.fixed }
        : {}),
    }
    result = link
      ? recordBill(result, item, fields, today)
      : changeEntry(result, { ...fields, id: uid(), type: row.type })
  }
  return result
}
export function billDrafts(text) {
  const list = []
  if (/\b(weekly|daily|fortnightly|weeks?|days?)\b/i.test(text)) return list
  for (const [re, t, interval] of [
    [/wi[ -]?fi/i, 1, 1],
    [/electric/i, 0, 2],
    [/lpg|cylinder/i, 2, 3],
  ]) {
    if (!re.test(text)) continue
    const segment = text.split(/,\s+(?!\d)|\band\b/i).find((x) => re.test(x)) || text
    const amount = segment
      .replace(/\b\d{4}-\d{2}-\d{2}\b/g, '')
      .match(/₹\s*([\d,]+(?:\.\d+)?)|\b(\d{3,})\b/)
    const refill = /refill/i.test(segment)
    const months = segment.match(/every\s+(\d+)\s+months?/i)
    if (months && (+months[1] < 1 || +months[1] > 120)) return []
    const n = /once|one.time/i.test(segment)
      ? 0
      : /half.year|six months/i.test(segment)
        ? 6
        : /annual|yearly/i.test(segment)
          ? 12
          : months
            ? +months[1]
            : /three months|3 months/i.test(segment)
              ? 3
              : /two months|2 months/i.test(segment)
                ? 2
                : /monthly|every month/i.test(segment)
                  ? 1
                  : interval
    const exact = segment.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0]
    const day = segment.match(/\b(?:on the |on )?(\d{1,2})(?:st|nd|rd|th)\b/i)?.[1]
    const a = amount ? parseAmount((amount[1] || amount[2]).replaceAll(',', '')) : null
    list.push({
      ...rule(t),
      start: refill
        ? ''
        : exact || (+day <= 31 && +day > 0 ? dayOf(+day < +today.slice(-2) ? next : month, +day) : ''),
      name: t === 1 ? 'Home Wi-Fi' : rule(t).name,
      interval: refill ? null : n,
      amount: a,
      variable: t !== 1 || !a,
    })
  }
  return list
}
export function setupValues(s) {
  const fields = { salary: '', rent: '', food: '', wifi: '', saving: '' }
  for (const piece of s.split(/,\s+|\band\b/i)) {
    const key = Object.entries({
      salary: /earn|salary/i,
      rent: /rent/i,
      food: /food/i,
      wifi: /wi[ -]?fi/i,
      saving: /save|saving/i,
    }).find(([, re]) => re.test(piece))?.[0]
    if (key) fields[key] = numbers(piece)[0] || ''
  }
  return fields
}
export function amountText(v) {
  return toInput(v ?? 0)
}
