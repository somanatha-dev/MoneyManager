// Turns a sentence into rows to check: entries, bills, or a starting plan. It fills in only what was said.
// Whatever is missing stays empty, so that the person is asked instead of given a guess.
import { templateFor } from './billCards.js'
import { likelyMatches, rule, templates, unpaid, validDate } from './bills.js'
import { openLoans } from './insights.js'
import { capital, numberPattern, readAmounts, readDate, tidy, toNumber } from './language.js'
import { effective, parseAmount, shift, sum, toInput, uid } from './model.js'
import { suggestCategory, words } from './suggest.js'

/** Cuts a text at commas, "and" and new lines, so that every piece has an amount of its own. */
function pieces(text, whole = () => false) {
  const parts = String(text)
    .split(/\s*(?:[;\n]+|,(?!\d)|(?<!\d),(?=\d)|\band\b|\bthen\b|\bplus\b|&)\s*/i)
    .map((part) => part.trim())
    .filter(Boolean)
  const joined = []
  let waiting = []
  for (const part of parts) {
    if (readAmounts(part).length || whole(part)) {
      joined.push([...waiting, part].join(', '))
      waiting = []
    } else waiting.push(part)
  }
  if (waiting.length && joined.length) joined.push([joined.pop(), ...waiting].join(' and '))
  return joined
}

const kinds = [
  ['repay', /\b(?:repaid|re-?pay(?:ment|ing)?|paid back|pay back|gave back|returned)\b/],
  ['borrow', /\b(?:borrow(?:ed|ing)?|lent me|loan from)\b/],
  [
    'invest',
    /\b(?:invest(?:ed|ment)?s?|sips?|mutual funds?|fixed deposit|fd|ppf|nps|stocks?|shares?|(?:moved?|transfer(?:red)?|put) (?:in)?to (?:my )?savings?)\b/,
  ],
  ['salary', /\b(?:salary|wages|stipend|pay ?check)\b/],
  ['income', /\b(?:received|got|income|refund(?:ed)?|cashback|interest|bonus|sold|earned|credited)\b/],
]
function kindOf(text) {
  const s = tidy(text)
  const kind = kinds.find(([, pattern]) => pattern.test(s))?.[0] || 'expense'
  // "Paid the cook her salary" is money going out.
  if (['salary', 'income'].includes(kind) && /\b(?:paid|gave|spent|bought)\b/.test(s)) return 'expense'
  return kind
}

const opening =
  /^(?:invest(?:ed)? in|borrowed(?: money)? from|transferred to|moved to|put in|i|we|borrowed|invested|also|just|have|had|paid|spent|bought|purchased|received|got|gave|took|a|an|the|my|for|on|of|at|to|in|was|were|is|rs|worth)\s+/i
const ending = /\s+(?:for|on|of|at|to|in|was|were|is|a|an|the|my|and|worth|costing|by|from)$/i
/** What is left of a piece after its amount and date. */
function noteOf(piece, remove) {
  let note = piece
  for (const part of remove.filter(Boolean)) {
    const at = note.toLowerCase().indexOf(part.toLowerCase())
    if (at >= 0) note = note.slice(0, at) + ' ' + note.slice(at + part.length)
  }
  note = note
    .replace(/[()"“”:]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  for (let old = ''; old !== note;) {
    old = note
    note = (note + ' ').replace(opening, '').trim()
    note = (' ' + note).replace(ending, '').trim()
  }
  return capital(note.replace(/^[\s,.-]+|[\s,.-]+$/g, '')).slice(0, 100)
}

/** The unpaid bill a payment is probably for, or nothing. The nearest date wins. */
export function matchBill(row, db, today) {
  const note = words(row.note || '')
  if (row.type !== 'expense' || !note) return undefined
  const template = templateFor(row.note)
  const distance = (item) => Math.abs(Date.parse(item.due) - Date.parse(row.date))
  return unpaid(db, today)
    .filter(({ b }) => {
      const name = words(b.name)
      return (
        (b.template < templates.length - 1 && b.template === template) ||
        (name && (' ' + note + ' ').includes(' ' + name + ' '))
      )
    })
    .filter((item) => distance(item) <= 45 * 86400000)
    .sort((a, b) => distance(a) - distance(b))[0]
}
/** Entries that look the same as a row: same day, same amount, and the same category or description. */
export function sameAs(row, records) {
  const amount = parseAmount(row.raw)
  return records.filter(
    (r) =>
      r.type === row.type &&
      r.date === row.date &&
      r.amount === amount &&
      (r.type !== 'expense' || r.cat === row.cat || words(r.note || '') === words(row.note))
  )
}
/** Expenses already saved for the bill a row pays, so that the bill can be linked to one of them. */
export function linkable(row, db, item) {
  if (!item || !row.link) return []
  const amount = parseAmount(row.raw)
  return likelyMatches(db, item, amount, row.date).filter((r) => r.amount === amount && r.date === row.date)
}

/** "250 lunch and 90 auto yesterday" is about one day, said at the end. A comma would keep the two apart. */
function dayAfter(parts, i, text, today) {
  const next = parts[i + 1]
  if (!next || !text.includes(parts[i])) return null
  const rest = text.slice(text.indexOf(parts[i]) + parts[i].length)
  if (!new RegExp('^\\s+(?:and|&|plus)\\s', 'i').test(rest)) return null
  const when = readDate(next, today)
  if (!when) return dayAfter(parts, i + 1, text, today)
  return tidy(next).endsWith(when.words) ? when.date : null
}

export function readEntries(text, db, today) {
  let shared = null
  const parts = pieces(text).slice(0, 20)
  return parts.map((piece, i) => {
    const amounts = readAmounts(piece)
    // "3 coffees 450" costs 450. A marked amount is always the one meant.
    const amount = amounts.find(({ marked }) => marked) || amounts.at(-1)
    const when = readDate(piece, today)
    // "Yesterday lunch 120, auto 60" is about one day. "Auto 60 yesterday" only speaks for itself.
    if (when) shared = tidy(piece).indexOf(when.words) < tidy(piece).indexOf(tidy(amount.raw)) ? when.date : null
    const date = when?.date ?? shared ?? (dayAfter(parts, i, text, today) || today)
    const type = kindOf(piece.replace(amount.raw, ' '))
    const note = noteOf(piece, [amount.raw, when?.words])
    const hint = type === 'expense' ? suggestCategory(note, db) : null
    const cat = db.cats.find(({ id }) => id === hint?.cat)
    const row = {
      key: uid(),
      type,
      note,
      raw: toInput(amount.value),
      date: date > today ? today : date,
      cat: cat?.id || '',
      level: cat ? cat.level : '',
      source: hint?.source || '',
      link: null,
    }
    if (type === 'repay') {
      const loans = openLoans(db)
      row.loan =
        (loans.find((loan) => words(piece).includes(words(loan.note))) || (loans.length === 1 && loans[0]) || {}).id ||
        ''
    }
    const item = matchBill(row, db, today)
    if (item && (item.estimate || item.amount == null || item.amount === amount.value)) row.link = true
    return row
  })
}

/** The rows of a form as the entries to save. Throws the first thing that is missing, in words for the person. */
export function entriesFrom(rows, db, today, time) {
  if (!rows.length) throw Error('Add at least one entry.')
  return rows.map((row, i) => {
    const place = rows.length > 1 ? ` in entry ${i + 1}` : ''
    const amount = parseAmount(row.raw)
    if (!amount) throw Error(`Enter an amount${place}.`)
    if (!validDate(row.date) || row.date > today) throw Error(`Choose a day up to today${place}.`)
    const item = matchBill(row, db, today)
    if (item && row.link == null) throw Error(`Say whether this pays your ${item.b.name} bill${place}.`)
    const linked = item && row.link
    const base = {
      id: row.key,
      type: row.type,
      amount,
      date: row.date,
      time: row.date === today ? time : '12:00',
      note: row.note.trim(),
    }
    if (linked) {
      const bill = { id: item.b.id, original: item.original }
      if (row.existingId) return { ...base, bill, existing: row.existingId }
      if (linkable(row, db, item).length && !row.createNew)
        throw Error(`This may already be saved. Choose which one it is${place}.`)
      const cat = db.cats.some(({ id, archived }) => id === row.cat && !archived) ? row.cat : ''
      return {
        ...base,
        bill,
        separate: true,
        ...(cat && { cat }),
        ...(row.level !== '' && { level: Number(row.level) }),
      }
    }
    if (row.type === 'expense') {
      if (!db.cats.some(({ id, archived }) => id === row.cat && !archived)) throw Error(`Choose a category${place}.`)
      if (row.level === '' || row.level == null) throw Error(`Say how necessary it was${place}.`)
      Object.assign(base, { cat: row.cat, level: Number(row.level) })
    }
    if (row.type === 'borrow' && !base.note) throw Error(`Say who lent it${place}.`)
    if (row.type === 'repay') {
      if (!row.loan) throw Error(`Choose the loan you paid back${place}.`)
      base.loan = row.loan
    }
    if (sameAs(row, db.rows).length && !row.createNew)
      throw Error(`The same entry is already saved${place}. Remove it, or say that you paid twice.`)
    return { ...base, ...(row.createNew && { separate: true }) }
  })
}

// ---- Bills

const everyMonths = new RegExp(`\\b(?:every|each|once (?:in|every))\\s+(${numberPattern})\\s+months?\\b`)
const intervals = [
  [0, /\b(?:once|one[- ]time|only once|single payment)\b/],
  [6, /\b(?:half[- ]yearly|semi-?annual(?:ly)?|twice a year|every half year)\b/],
  [3, /\b(?:quarterly|every quarter|per quarter)\b/],
  [12, /\b(?:yearly|annual(?:ly)?|every year|per year|a year|each year)\b/],
  [1, /\b(?:monthly|every month|per month|a month|each month)\b/],
]
/** Bills repeat by the month here. Anything shorter has to be said, not silently changed. */
export const isTooOften = (text) =>
  /\b(?:daily|weekly|fortnightly|biweekly|every (?:other )?(?:day|week)|(?:every|each) \w+ (?:days|weeks)|per (?:day|week))\b/.test(
    tidy(text)
  )
// Names that say no more than the kind of bill does. "Netflix" says more than "Subscription".
const generic =
  /^(?:electric(?:ity)?|power|current|wi-?fi|internet|broadband|lpg|gas|cylinder|lpg cylinder|gas cylinder|house rent|rent|water|mobile|phone|mobile recharge|recharge|subscriptions?)$/i
const rhythm = (s) => {
  const months = everyMonths.exec(s)
  if (months) return { interval: toNumber(months[1]), words: months[0] }
  const refill =
    /\b(?:refills? )?(?:when (?:it )?(?:runs out|is empty|finishes)|no fixed date|as needed)\b|\brefills?\b/.exec(s)
  if (refill) return { interval: null, words: refill[0] }
  for (const [interval, pattern] of intervals) {
    const found = pattern.exec(s)
    if (found) return { interval, words: found[0] }
  }
  return null
}

export function readBills(text, db, today) {
  return pieces(text, (part) => rhythm(tidy(part)))
    .slice(0, 12)
    .map((piece) => {
      const s = tidy(piece)
      const found = rhythm(s)
      const amounts = readAmounts(piece)
      const amount = amounts.find(({ marked }) => marked) || amounts[0]
      const when = readDate(piece, today, true)
      const about = /\b(?:about|around|approx(?:imately)?|roughly|nearly|~|estimated?|usually)\b/.exec(s)?.[0]
      const typed = noteOf(piece, [
        amount?.raw,
        found?.words,
        when?.words,
        about,
        'starting',
        'beginning',
        'due',
        'bill',
      ])
      const template = templateFor(typed || piece)
      const own = template < templates.length - 1
      const base = rule(template)
      const interval = found ? found.interval : null
      return {
        ...base,
        name: own && (!typed || generic.test(typed)) ? templates[template] : typed || 'New bill',
        amount: amount?.value ?? null,
        variable: !amount || !!about || (base.variable && !amount?.marked && !!about),
        interval: found ? interval : 1,
        start: interval === null && found ? '' : when?.date || '',
        lead: interval === null && found ? null : base.lead,
        cat: suggestCategory(typed, db)?.cat || '',
        /** What was not said. The form asks for these. */
        unsaid: [!found && 'interval', !when && !(found && interval === null) && 'start', !amount && 'amount'].filter(
          Boolean
        ),
      }
    })
}

/** The bill that is already scheduled under this name, if there is one. */
const sameBill = (b, db) =>
  db.bills.find((x) => x.status !== 'ended' && x.id !== b.id && words(x.name) === words(b.name))
/** The same, or a bill of a kind that most homes have once, such as electricity or rent. It may still be another. */
export const likeBill = (b, db) =>
  sameBill(b, db) || (b.template < 5 && db.bills.find((x) => x.status !== 'ended' && x.template === b.template)) || null

const billFields = [
  'id',
  'name',
  'template',
  'start',
  'interval',
  'variable',
  'amount',
  'level',
  'lead',
  'cat',
  'anchor',
  'end',
  'notes',
]
export function billsFrom(rows, db) {
  if (!rows.length) throw Error('Add at least one bill.')
  return rows.map((b) => {
    if (!b.name.trim()) throw Error('Give each bill a name.')
    if (b.interval !== null && !validDate(b.start)) throw Error(`Choose the first due date for ${b.name}.`)
    if (!b.variable && !b.amount) throw Error(`Enter the amount for ${b.name}, or say that it changes.`)
    const same = sameBill(b, db)
    if (same && b.replace !== same.id) throw Error(`${same.name} is already scheduled. Replace it or remove it here.`)
    const old = b.replace && db.bills.find((x) => x.id === b.replace && x.status !== 'ended')
    const fields = Object.fromEntries(billFields.filter((key) => b[key] !== undefined).map((key) => [key, b[key]]))
    return { ...fields, name: b.name.trim(), ...(old && { replaces: old.id }) }
  })
}

// ---- A starting plan

const parts = [
  ['salary', /\b(?:earn|salary|income|make|paid (?:on|every)|take[- ]home|get paid)\b/],
  ['saving', /\b(?:save|saving|savings|put aside|set aside)\b/],
  ['limit', /\b(?:limit|budget|at most|no more than|up to|spend (?:only )?(?:under|below|within))\b/],
  [
    'bills',
    /\b(?:rent|wi-?fi|internet|broadband|electric\w*|water|gas|lpg|emi|loan|insurance|mobile|phone|recharge|subscriptions?|netflix|maid|fees?|bills?|maintenance|school)\b/,
  ],
]
/** Monthly amounts from a sentence, as text for the fields of the form. */
export function readSetup(text, today) {
  const values = { salary: '', payday: '', limit: '', reserve: '', saving: '' }
  const costs = []
  for (const piece of pieces(text)) {
    const s = tidy(piece)
    const amount = readAmounts(piece)[0]
    if (!amount) continue
    const kind = parts.find(([, pattern]) => pattern.test(s))?.[0] || 'spending'
    const day = /\b(?:on|every)?\s*(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)\b/.exec(s)?.[1]
    if (kind === 'salary') {
      values.salary = toInput(amount.value)
      if (day >= 1 && day <= 31) values.payday = String(Number(day))
    } else if (kind === 'saving' || kind === 'limit') values[kind] = toInput(amount.value)
    else {
      const name = noteOf(piece, [
        amount.raw,
        /\b(?:about|around|a month|per month|monthly|every month)\b/.exec(s)?.[0],
        /\bspend\b/.exec(s)?.[0],
      ])
      costs.push({
        name: capital(name.replace(/^(?:(?:pay|spend|for|on)\s+)+/i, '')) || 'Spending',
        amount: amount.value,
        bill: kind === 'bills',
      })
    }
  }
  const total = sum(costs)
  const bills = sum(costs.filter(({ bill }) => bill))
  // Rent alone says nothing about a whole month. A limit needs everyday costs too.
  if (!values.limit && total > bills) values.limit = toInput(total)
  if (bills) values.reserve = toInput(bills)
  return { ...values, costs, empty: !Object.values(values).some(Boolean), today }
}

/** A savings goal from "₹80,000 for a laptop at ₹5,000 monthly". */
export function readGoal(text) {
  const s = tidy(text)
  const amounts = readAmounts(text)
  const monthly =
    amounts.find(({ index, raw }) => {
      const [before, after] = [tidy(text.slice(0, index)), tidy(text.slice(index + raw.length))]
      return (
        /(?:save|saving|at|of|with|by|putting)\s*$/.test(before) &&
        /^(?:a month|per month|monthly|every month|each month|\/ ?month|p\.?m)/.test(after)
      )
    }) ||
    amounts.find(({ index, raw }) =>
      /^(?:a month|per month|monthly|every month|each month|\/ ?month)/.test(tidy(text.slice(index + raw.length)))
    )
  const target = amounts.filter((x) => x !== monthly).sort((a, b) => b.value - a.value)[0]
  const name =
    /\bfor (?:a |an |my |the |our |some )?(?:new )?([a-z][a-z ]{1,30}?)(?=\s*(?:$|[,.?]|\bat\b|\bby\b|\bwith(?:in)?\b|\bover\b|\band\b|\bin\b|\bsaving\b|\bcosting\b|₹|\d))/.exec(
      s
    )?.[1] ||
    /\b(?:buy|get) (?:a |an |my |the )?(?:new )?([a-z][a-z ]{1,30}?)(?=\s*(?:$|[,.?]|\bat\b|\bby\b|\bfor\b|\band\b|₹|\d))/.exec(
      s
    )?.[1]
  // "in 6 months" and "within a year" say how long it may take.
  const time = new RegExp(
    `\\b(?:in|within|over|for|next) (?:the next |the coming |next )?(${numberPattern}) (month|year)s?\\b`
  ).exec(s)
  return {
    name: name ? capital(name.trim()) : '',
    target: target?.value ?? null,
    monthly: monthly?.value ?? null,
    months: time ? toNumber(time[1]) * (time[2] === 'year' ? 12 : 1) : null,
  }
}

/** The day a plan should start from: the month after this one, or this one while it is still empty. */
export const planMonth = (db, today) =>
  effective(db.plans, today.slice(0, 7)).since || db.rows.length
    ? shift(today.slice(0, 7) + '-28', 5).slice(0, 7)
    : today.slice(0, 7)
