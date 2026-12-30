// Reads what someone typed: amounts, dates, periods, categories and limits. It works on the device, without AI,
// and it says so when it cannot tell.
import { advance, datePart, dayOf, earlier, label, lastDay, shift, weekStart } from './model.js'
import { validDate } from './bills.js'

export const tidy = (text) =>
  String(text)
    .toLowerCase()
    .replace(/[‘’`]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()

const monthNames = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
]
const monthPattern =
  'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?'
const monthIndex = (name) => monthNames.findIndex((month) => month.startsWith(name.slice(0, 3)))
const weekdays = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const weekdayPattern =
  'sun(?:day)?|mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:rs(?:day)?)?|fri(?:day)?|sat(?:urday)?'
const numberWords = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  twelve: 12,
}
export const numberPattern = '\\d{1,3}|' + Object.keys(numberWords).join('|')
export const toNumber = (word) => numberWords[word] ?? Number(word)

// ---- Amounts

const scales = { k: 1e3, thousand: 1e3, lakh: 1e5, lac: 1e5, crore: 1e7, cr: 1e7, hundred: 100 }
const amountPattern =
  /(₹|\brs\.?|\binr\b)?\s*(\d[\d,]*(?:\.\d{1,2})?)(?:\s*(k|thousand|lakhs?|lacs?|crores?|cr|hundred)\b)?(\s*(?:rupees|rs\b|\/-))?/gi
// A number followed or led by one of these is a date, a count or a share, not money.
const countAfter = new RegExp(
  `^(?:st|nd|rd|th|%|:\\d|[-/]\\d|\\s*(?:percent|per cent|months?|mths?|days?|weeks?|years?|yrs?|am|pm|times?|entries|contributions?|instal?lments?|emis?|kgs?|grams?|gms?|g|ltrs?|litres?|liters?|ml|pcs|pieces?|people|persons?|(?:${monthPattern}))\\b)`,
  'i'
)
const countBefore = new RegExp(`(?:\\d[-/:]|\\b(?:${monthPattern})\\.?\\s*|\\bevery\\s+|\\bday\\s+|\\bage\\s+)$`, 'i')

/** Every amount in a text, in paise, with where it stands. */
export function readAmounts(text) {
  const found = []
  for (const match of String(text).matchAll(amountPattern)) {
    const [raw, sign, digits, scale, after] = match
    const start = match.index + raw.indexOf(digits, sign ? raw.indexOf(sign) + sign.length : 0)
    const rest = text.slice(match.index + raw.length)
    if (!sign && !after && !scale && (countAfter.test(rest) || countBefore.test(text.slice(0, start)))) continue
    const number = Number(digits.replaceAll(',', ''))
    const value = Math.round(number * (scales[scale?.toLowerCase().replace(/s$/, '')] || 1) * 100)
    if (!Number.isSafeInteger(value) || value <= 0 || value > 999999999999) continue
    const lead = raw.length - raw.trimStart().length
    found.push({ value, index: match.index + lead, raw: raw.trim(), marked: !!(sign || after) })
  }
  return found
}

// ---- Dates and periods

function dated(day, month, year, today, ahead) {
  const index = monthIndex(month)
  const own = Number(today.slice(0, 4))
  const make = (y) => `${y}-${String(index + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  if (year) return make(year)
  // Without a year it is the nearest one: the last that has been, unless it is just ahead.
  const near = make(own)
  if (ahead) return near >= today ? near : make(own + 1)
  return near <= shift(today, 92) ? near : make(own - 1)
}
const dayMonth = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?(?:\\s+of)?\\s+(${monthPattern})\\b(?:\\s*,?\\s*(\\d{4}))?`)
const monthDay = new RegExp(`\\b(${monthPattern})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?!\\d)(?:\\s*,?\\s*(\\d{4}))?`)

/**
 * The first exact day in a text, and the words that said so. `ahead` is for a day still to come, such as a
 * first due date. Otherwise a weekday or a bare "the 5th" is the last one that has been.
 */
export function readDate(text, today, ahead = false) {
  const s = tidy(text)
  const say = (date, words) => (validDate(date) ? { date, words } : null)
  let m
  if ((m = /\b\d{4}-\d{2}-\d{2}\b/.exec(s))) return say(m[0], m[0])
  if ((m = /\b(\d{1,2})[/.](\d{1,2})[/.](\d{4})\b/.exec(s)))
    return say(`${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`, m[0])
  if ((m = /\bday before yesterday\b/.exec(s))) return say(shift(today, -2), m[0])
  if ((m = /\byesterday\b/.exec(s))) return say(shift(today, -1), m[0])
  if ((m = /\b(?:today|this morning|this evening|tonight|just now)\b/.exec(s))) return say(today, m[0])
  if ((m = /\btomorrow\b/.exec(s))) return say(shift(today, 1), m[0])
  if ((m = dayMonth.exec(s))) return say(dated(m[1], m[2], m[3], today, ahead), m[0])
  if ((m = monthDay.exec(s))) return say(dated(m[2], m[1], m[3], today, ahead), m[0])
  if ((m = new RegExp(`\\b(?:(last|on|this|next)\\s+)?(${weekdayPattern})\\b`).exec(s)) && (m[1] || m[2].length > 3)) {
    const wanted = weekdays.findIndex((name) => name.startsWith(m[2].slice(0, 3)))
    const own = new Date(today + 'T00:00:00Z').getUTCDay()
    const back = (own - wanted + 7) % 7
    if (ahead || m[1] === 'next') return say(shift(today, (7 - back) % 7 || 7), m[0])
    return say(shift(today, -(back || (m[1] === 'last' ? 7 : 0))), m[0])
  }
  if ((m = /\b(?:on\s+)?(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)\b/.exec(s)) && m[1] >= 1 && m[1] <= 31) {
    const month = datePart(today)
    const own = dayOf(month, Number(m[1]))
    if (ahead) return say(own >= today ? own : dayOf(advance(month, 1), Number(m[1])), m[0])
    return say(own <= today ? own : dayOf(advance(month, -1), Number(m[1])), m[0])
  }
  return null
}

const title = (text) => text.charAt(0).toUpperCase() + text.slice(1)
export function nameMonth(month, today) {
  const own = month.slice(0, 4) === today.slice(0, 4)
  return label(month, { month: 'long', ...(own ? {} : { year: 'numeric' }) })
}
export function nameSpan(from, to, today) {
  const year = (date) => (date.slice(0, 4) === today.slice(0, 4) ? '' : ' ' + date.slice(0, 4))
  if (from === to) return label(from) + year(from)
  if (from.slice(8) === '01' && to === lastDay(datePart(from))) return nameMonth(datePart(from), today)
  if (datePart(from) === datePart(to)) return `${Number(from.slice(8))} to ${label(to)}${year(to)}`
  return `${label(from)}${year(from) === year(to) ? '' : year(from)} to ${label(to)}${year(to)}`
}
/** A month as far as it has gone. */
const wholeMonth = (month, today) => ({
  from: month + '-01',
  to: datePart(today) === month ? today : lastDay(month),
  name: nameMonth(month, today),
  unit: 'month',
})

/**
 * The period a text speaks of, or null when it names none. `to` can lie in the future: "next week" is for
 * bills. Whoever adds up spending stops at today.
 */
export function readPeriod(text, today) {
  const s = tidy(text)
  const month = datePart(today)
  const say = (from, to, unit, words) => ({ from, to, unit, name: nameSpan(from, to, today), words })
  let m
  // "from 1 dec to 15 dec", "between 1 and 15 december", "since november"
  if ((m = /\b(?:from|between)\s+(.+?)\s+(?:to|and|till|until|-)\s+(.+)$/.exec(s))) {
    const last = readDate(m[2], today)
    const bare = /^(\d{1,2})(?:st|nd|rd|th)?$/.exec(m[1])
    const first = bare && last ? { date: dayOf(datePart(last.date), Number(bare[1])) } : readDate(m[1], today)
    if (first && last && first.date <= last.date) return say(first.date, last.date, 'custom', m[0])
    const months = [m[1], m[2]].map((part) => new RegExp(`^(${monthPattern})\\b`).exec(part)?.[1])
    if (months[0] && months[1]) {
      const [a, b] = months.map((name) => datePart(dated(1, name, null, today)))
      if (a <= b) return say(a + '-01', b === month ? today : lastDay(b), 'custom', m[0])
    }
  }
  if ((m = /\bsince\s+(.+)$/.exec(s))) {
    const first = readDate(m[1], today)
    if (first && first.date <= today) return say(first.date, today, 'custom', 'since ' + first.words)
    const named = new RegExp(`^(${monthPattern})\\b`).exec(m[1])
    if (named) return say(dated(1, named[1], null, today), today, 'custom', 'since ' + named[1])
  }
  if ((m = new RegExp(`\\b(?:last|past|previous)\\s+(${numberPattern})\\s+(day|week|month|year)s?\\b`).exec(s))) {
    const n = Math.max(1, toNumber(m[1]))
    if (m[2] === 'day') return say(shift(today, 1 - n), today, 'custom', m[0])
    if (m[2] === 'week') return say(shift(today, 1 - 7 * n), today, 'custom', m[0])
    const first = advance(month, 1 - (m[2] === 'year' ? 12 * n : n)) + '-01'
    return say(first, today, 'custom', m[0])
  }
  if ((m = new RegExp(`\\b(?:next|coming|in the next)\\s+(${numberPattern})\\s+(day|week)s?\\b`).exec(s)))
    return say(today, shift(today, toNumber(m[1]) * (m[2] === 'week' ? 7 : 1)), 'custom', m[0])
  if ((m = /\b(this|current|last|previous|past|next|coming)\s+(week(?:end)?|month|year)\b/.exec(s))) {
    const by = /last|previous|past/.test(m[1]) ? -1 : /next|coming/.test(m[1]) ? 1 : 0
    if (m[2] === 'month') {
      const target = advance(month, by)
      return { ...wholeMonth(target, today), words: m[0] }
    }
    if (m[2] === 'year') {
      const year = String(Number(today.slice(0, 4)) + by)
      return { from: year + '-01-01', to: by ? year + '-12-31' : today, unit: 'year', name: year, words: m[0] }
    }
    const from = shift(weekStart(today), by * 7)
    if (m[2] === 'weekend') return say(shift(from, 5), shift(from, 6), 'custom', m[0])
    return { ...say(from, by ? shift(from, 6) : today, 'week', m[0]), week: by }
  }
  const day = readDate(s, today)
  if (day) return say(day.date, day.date, 'day', day.words)
  // "may" and "mar" are also ordinary words, so a month needs a small word or a year beside it.
  if (
    (m = new RegExp(
      `\\b(?:(?:in|for|of|during|last|this|about|and|vs|than|to)\\s+)?(${monthPattern})\\b(?:\\s+(\\d{4}))?`
    ).exec(s)) &&
    (m[2] || m[1].length > 3 || m[0] !== m[1])
  ) {
    const target = datePart(dated(1, m[1], m[2], today))
    if (target <= advance(month, 12)) return { ...wholeMonth(target, today), words: m[0] }
  }
  return null
}

/** The same stretch of time one step earlier, day for day. */
export function periodBefore({ from, to, unit }) {
  const month = datePart(from)
  if (unit === 'month') {
    const prior = advance(month, -1)
    return { from: prior + '-01', to: to === lastDay(month) ? lastDay(prior) : dayOf(prior, Number(to.slice(8))) }
  }
  if (unit === 'year') {
    const year = Number(from.slice(0, 4)) - 1
    return { from: year + '-01-01', to: dayOf(year + to.slice(4, 7), Number(to.slice(8))) }
  }
  const length = unit === 'week' ? 7 : 1 + (Date.parse(to) - Date.parse(from)) / 86400000
  return { from: shift(from, -length), to: shift(to, -length) }
}
/** Whether both stretches have as many days. 28 days in February are not a fair match for 31. */
export const sameLength = (a, b) => Date.parse(a.to) - Date.parse(a.from) === Date.parse(b.to) - Date.parse(b.from)
export const daysIn = ({ from, to }) => 1 + (Date.parse(to) - Date.parse(from)) / 86400000

// ---- Limits and priority

/** "over ₹500" is strictly more than ₹500. "₹500 or more" includes it. */
export function readLimits(text) {
  const s = tidy(text)
  const amounts = readAmounts(s)
  const before = (words) =>
    amounts.find(({ index }) => new RegExp(`(?:${words})\\s*(?:than\\s*)?$`).test(s.slice(0, index)))?.value
  const after = (words) =>
    amounts.find(({ index, raw }) => new RegExp(`^\\s*(?:${words})\\b`).test(s.slice(index + raw.length)))?.value
  const range = /\bbetween\b/.test(s) && amounts.length >= 2 && amounts.slice(0, 2).map(({ value }) => value)
  const limits = range
    ? { atLeast: Math.min(...range), atMost: Math.max(...range) }
    : {
        over: before('over|above|more|greater|exceeding|exceeds|bigger|higher|larger|beyond|>'),
        atLeast: before('at least|minimum|min|>=|not less') ?? after('or more|and above|and up|or above|\\+|plus'),
        under: before('under|below|less|smaller|lower|cheaper|<'),
        atMost: before('at most|up ?to|maximum|max|<=|not more') ?? after('or less|and below|or below|or under'),
      }
  if (limits.atLeast != null) delete limits.over
  if (limits.atMost != null) delete limits.under
  return Object.fromEntries(Object.entries(limits).filter(([, value]) => value != null))
}

export function readLevel(text) {
  const s = tidy(text)
  if (/\b(?:un-?necessary|avoidable|wasted?|wasteful|useless|not (?:needed|necessary))\b/.test(s)) return 2
  if (/\bmoderate(?:ly)?\b/.test(s)) return 1
  if (/\b(?:necessary|essentials?|necessities|must[- ]haves?)\b/.test(s)) return 0
  return null
}

// ---- Categories

// Words that stand for several categories, and what those categories are called.
const groups = [
  {
    name: 'Food',
    words: /\b(?:food|foods|eating|meals?)\b(?! out)/,
    cats: /dining|food|restaurant|lunch|dinner|breakfast|snack|cafe|coffee|tea\b|grocer|vegetable|fruit|milk|dairy|meat|bakery|kitchen/i,
  },
  {
    name: 'Restaurants',
    words: /\b(?:restaurants?|dining|eat(?:ing)? out|takeaways?|take-?outs?|eating outside|dine)\b/,
    cats: /dining|restaurant|eating|takeaway|cafe/i,
    or: /food/i,
  },
  {
    name: 'Groceries',
    words: /\b(?:groceries|grocery|kirana|supermarket)\b/,
    cats: /grocer|kirana|supermarket/i,
    or: /vegetable|fruit|household/i,
  },
  {
    name: 'Transport',
    words: /\b(?:transport(?:ation)?|travel(?:ling)?|commut\w*|conveyance)\b/,
    cats: /transport|travel|commut|cab|taxi|auto|fuel|petrol|metro/i,
  },
  {
    name: 'Health',
    words: /\b(?:health|fitness|medical|medicines?)\b/,
    cats: /health|fitness|medic|pharma|doctor|gym/i,
  },
]
const singular = (word) => word.replace(/ies$/, 'y').replace(/([^s])s$/, '$1')
const plainWords = (text) =>
  ' ' +
  tidy(text)
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .map(singular)
    .join(' ') +
  ' '

/** The categories a text names, or null. It only ever gives categories this ledger has. */
export function readCategories(db, text) {
  const words = plainWords(text)
  const named = [...db.cats]
    .sort((a, b) => b.name.length - a.name.length)
    .filter(({ name }) => {
      const own = plainWords(name)
      return own.trim() && words.includes(own)
    })
  if (named.length) {
    // "Health & Fitness" also contains "Health". The longer name wins.
    const kept = named.filter(
      (cat) =>
        !named.some(
          (x) => x !== cat && x.name.length > cat.name.length && plainWords(x.name).includes(plainWords(cat.name))
        )
    )
    return { cats: kept.map(({ id }) => id), name: kept.map(({ name }) => name).join(' and ') }
  }
  const s = tidy(text)
  for (const group of groups) {
    if (!group.words.test(s)) continue
    const fit = (pattern) => (pattern ? db.cats.filter((cat) => pattern.test(cat.name)) : [])
    const found = [group.cats, group.or].map(fit).find((list) => list.length)
    if (!found) return { cats: [], name: group.name }
    return { cats: found.map(({ id }) => id), name: found.length === 1 ? found[0].name : group.name }
  }
  return null
}

// Words that carry no subject of their own. What is left after them is what to look for in the entries.
const fillers = new Set(
  (
    'a an the i me my mine we our you your it its this that these those is are was were be been am do does did done have has had ' +
    'how much many what which who when where why show list find see tell give get got all any some every each total sum overall amount ' +
    'money rupees rs inr spend spent spending spends expense expenses cost costs costed pay paid paying payment payments buy bought ' +
    'purchase purchases purchased entries entry transactions transaction record recorded records on for at to from of in by with about ' +
    'and or only just also please can could would should will shall than more less over above under below between least most before after ' +
    'during since until till so far now then there here out up went go gone take took again last previous past next this current week month ' +
    'year day days weeks months years today yesterday tomorrow average per daily monthly weekly yearly number times items item thing things ' +
    'high higher low lower up down again already still ' +
    'big biggest largest highest smallest top kind sort type category categories priority level necessary moderate unnecessary avoidable ' +
    'compared compare comparing versus vs same instead not no okay ok hey hi hello thanks think know want need like if while weekend whole entire'
  ).split(' ')
)
/** What someone asks about that is not a category: a shop, a person or a thing. */
export function readSubject(text, period) {
  let s = tidy(text)
  if (period?.words) s = s.replace(period.words, ' ')
  for (const { raw } of readAmounts(s)) s = s.replace(raw, ' ')
  const quoted = /"([^"]{2,40})"/.exec(s)?.[1]
  if (quoted) return quoted
  const wordsLeft = s
    .replace(/'s\b/g, '')
    .replace(new RegExp(`\\b(?:${monthPattern}|${weekdayPattern})\\b`, 'g'), ' ')
    .split(/[^a-z0-9&'-]+/)
    .filter((word) => word.length > 1 && !fillers.has(word) && !/^\d+$/.test(word))
  return wordsLeft.slice(0, 3).join(' ')
}

/** A typed search as filters: "dining over 500 last month". Null when it is only words to look for. */
export function readFilter(db, text, today) {
  const period = readPeriod(text, today)
  const found = readCategories(db, text)
  const limits = readLimits(text)
  const level = readLevel(text)
  const { over, atLeast } = limits
  if (!found?.cats.length && !period && level == null && over == null && atLeast == null) return null
  if (found && !found.cats.length) return null
  const rest = readSubject(found ? tidy(text).replace(new RegExp(tidy(found.name), 'g'), ' ') : text, period)
  const known = rest.split(' ').filter((word) => word && !readCategories(db, word))
  return {
    cats: found?.cats || [],
    name: found?.name || '',
    from: period ? period.from : '',
    to: period ? earlier(period.to, today) : '',
    period: period?.name || '',
    level,
    ...limits,
    text: known.join(' '),
  }
}

const opening =
  /^(?:invest(?:ed)? in|borrowed(?: money)? from|transferred to|moved to|put in|i|we|borrowed|invested|also|just|have|had|paid|spent|bought|purchased|received|got|gave|took|a|an|the|my|for|on|of|at|to|in|was|were|is|rs|worth)\s+/i
const ending = /\s+(?:for|on|of|at|to|in|was|were|is|a|an|the|my|and|worth|costing|by|from|rs)$/i
/** The words that say what it was. "I bought a top for rs" is about a top. */
export function gist(text) {
  let words = text.replace(/\s+/g, ' ').trim()
  for (let old = ''; old !== words;) {
    old = words
    words = (words + ' ').replace(opening, '').trim()
    words = (' ' + words).replace(ending, '').trim()
  }
  return words
}

export { title as capital }
