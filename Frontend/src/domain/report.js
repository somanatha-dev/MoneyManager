// What is sent when something breaks, the same in both apps and on the server. A report says where it happened and which
// known mistake it was. It never says anything that somebody typed or saw.
import { isRefused } from './account.js'
import { uid } from './model.js'

/** Who and where, in what somebody writes: addresses, UPI ids, bank codes, phone, card and account numbers. */
export const contacts = [
  [/https?:\/\/\S+|\bwww\.\S+/gi, '[link]'],
  [/[\w.+-]+@[\w.-]+/g, '[contact]'],
  [/\b[A-Z]{4}0[A-Z0-9]{6}\b/gi, '[bank]'],
  [/\b[A-Z]{5}\d{4}[A-Z]\b/gi, '[id]'],
  // An amount never has this many digits in a row.
  [/(?<!\d)\+?\d{1,3}[\s-]?\d{5}[\s-]?\d{5}(?!\d)|(?<!\d)\d{5}[\s-]\d{5}(?!\d)/g, '[number]'],
  [/(?<!\d)\d{4}[\s-]\d{4}[\s-]\d{4}(?:[\s-]\d{1,7})?(?!\d)/g, '[number]'],
  [/(?<![\d,.])\d{9,}/g, '[number]'],
  [/\b(?:a\/c|acc(?:oun)?t|card)\s*(?:no\.?|number)?\s*[x*]*\d{3,}/gi, '[account]'],
]
const moneyBefore = /(?:₹|\brs\.?|\binr)\s?$/i
const moneyAfter = /^\s?(?:₹|rs\b|rupees?\b|lakhs?\b|crores?\b|k\b)/i
/**
 * What somebody wrote about a crash, without amounts and without anything that says who or where. "Step 2" may stay.
 * Whatever somebody types, this takes no longer than reading it: no pattern here has to try the same letters again.
 */
export function cleanNote(text) {
  let clean = String(text ?? '').slice(0, 1000)
  for (const [pattern, word] of contacts) clean = clean.replace(pattern, word)
  return clean
    .replace(/[\d०-९]+(?:[,.][\d०-९]+)*/g, (number, at, whole) => {
      const isLong = number.replace(/[,.]/g, '').length > 2
      const isMoney = moneyBefore.test(whole.slice(Math.max(0, at - 5), at)) || moneyAfter.test(whole.slice(at + number.length, at + number.length + 9))
      return isLong || isMoney ? '#' : number
    })
    .replace(/(?:₹|\brs\.?|\binr)\s?#/gi, '#')
    .replace(/#\s?(?:₹|rs\b|rupees?\b|lakhs?\b|crores?\b|k\b)/gi, '#')
    .trim()
    .slice(0, 500)
}

/** A name from the program, such as "rows" or "report.total". */
const word = String.raw`(?![\w$.]*\d{3})[A-Za-z_$][\w$.]{0,59}`
/**
 * What JavaScript, React and Expo say about a mistake in a program. Only these words are ever sent. An error can also
 * repeat what somebody typed, such as "Choose the first due date for Rent", and nobody could take all of that out.
 */
const known = [
  `Cannot (?:read|set) properties of (?:undefined|null)(?: \\((?:reading|setting) '${word}'\\))?`,
  `Cannot (?:read|set) property '${word}' of (?:undefined|null)`,
  `(?:undefined|null) is not an object(?: \\(evaluating '${word}'\\))?`,
  `(?:\\(intermediate value\\)\\.)?${word} is not (?:a function|a constructor|iterable|defined)`,
  `(?:Property '${word}' doesn't exist|Can't find variable: ${word}|Cannot access '${word}' before initialization)`,
  'Assignment to constant variable',
  'Maximum call stack size exceeded',
  'Invalid (?:time value|array length|count value|string length)',
  'Do not know how to serialize a BigInt',
  'Cannot mix BigInt and other types',
  'Minified React error #\\d{1,4}',
  'Maximum update depth exceeded',
  'Rendered (?:more|fewer) hooks than',
  'Element type is invalid',
  'Objects are not valid as a React child',
  'Text strings must be rendered within a <Text> component',
  `(?:Cannot find native module|Calling the) '${word}'(?: function has failed)?`,
  '(?:The quota has been exceeded|database or disk is full|Out of memory)',
].map((words) => new RegExp('^' + words))

/** "TypeError: Cannot read properties of undefined (reading 'rows')", or only "Error" when its words may be private. */
export function cleanWhat(text) {
  const [, name = 'Error', words = ''] = /^(?:([A-Z][A-Za-z]{0,30}(?:Error|Exception)|Error)(?:: |$))?([\s\S]*)$/.exec(text) ?? []
  const plain = words.replace(/^Invariant Violation: /, '')
  const [said] = known.map((pattern) => pattern.exec(plain)?.[0]).filter(Boolean)
  return said ? name + ': ' + said : name
}

const isCode = /^[\w$~-][\w$.~-]{0,79}\.(?:[cm]?[jt]sx?|bundle|hbc)$/
const caller = /^(?:at )?(?:async |new )?([\w$.<>]{1,60})(?: \[as [\w$]{1,40}\])?(?: \(|@)/
/** One step of the way to the mistake: "total (Reports.jsx:12:5)". Folders are left out, they can have somebody's name. */
function cleanStep(line) {
  const end = /:(\d{1,9}:\d{1,9})\)?$/.exec(line)
  if (!end) return ''
  // The last word before the numbers is the address, and what follows "?" or "&" in it is not a part of the name.
  const address = line.slice(0, end.index).split(/[\s(@]/).at(-1).split(/[?&]/)[0]
  let name = address.split(/[\\/]/).filter(Boolean).at(-1) ?? ''
  if (!isCode.test(name)) {
    // A phone that runs a fix from the air may name the code by a key without an ending.
    if (!line.includes('address at ')) return ''
    name = 'app.bundle'
  }
  const at = `${name}:${end[1]}`
  const [, by = ''] = caller.exec(line) ?? []
  return by && !/\d{3}|anonymous/.test(by) ? `${by} (${at})` : at
}
export const cleanPlace = (lines) =>
  lines
    .map((line) => cleanStep(line.trim()))
    .filter(Boolean)
    .slice(0, 12)
/** The way to the mistake. Browsers and phones each write it differently. */
export function placeOf(error) {
  const lines = String(error?.stack ?? '')
    .replace(String(error?.message || '\0'), '')
    .split('\n')
    // Extensions of a browser add programs of their own to every page.
    .filter((line) => !/-extension:\/\//.test(line))
  const own = lines.filter((line) => !/node_modules|node:/.test(line))
  const place = cleanPlace(own)
  return place.length ? place : cleanPlace(lines)
}
/** The page, and the sheet on top of it. */
export const cleanScreen = (text) => (/^[A-Za-z]{2,20}(?:, [A-Za-z]{2,24})?$/.test(text) ? text : '')

/** No connection, a server that said no, or somebody who changed their mind. Nothing is broken then. */
const isExpected = (error) =>
  typeof error?.status === 'number' ||
  /^(?:Abort|Timeout|NotAllowed|Network)Error$/.test(error?.name) ||
  // Also a page that was open while a new version was put online. The files of the old one are gone.
  /failed to fetch|network request failed|load failed|dynamically imported module|importing a module script/i.test(error?.message)

const most = 10
const day = 86400
/**
 * Tells the server what broke. `about()` says on which screen, and a phone also which app and model. `kept` keeps
 * reports until they are sent, because an app that has just crashed cannot send anything.
 *
 * Nothing in here may ever throw, or a report about a report would follow, and so on.
 */
export function createReporter({ account, kept, about }) {
  /** Each problem once until the app starts again, or a mistake that repeats would send hundreds. */
  const told = new Set()
  let waiting = null
  let last = null
  let sending = null
  let pausedUntil = 0

  const list = () => (waiting ??= kept.read('reports', Array.isArray) ?? [])
  function keep(next) {
    waiting = next.slice(-most)
    if (waiting.length) kept.write('reports', waiting)
    else kept.remove('reports')
  }
  const forget = ({ id }) => keep(list().filter((item) => item.id !== id))
  const isAllowed = () => account.get().prefs.reports !== false

  function tell(kind, error) {
    try {
      if (isExpected(error)) return
      const what = cleanWhat(`${error?.name ?? 'Error'}: ${error?.message ?? ''}`)
      const place = placeOf(error)
      // Without a place it is not ours.
      if (kind === 'error' && !place.length) return
      const { screen = '', ...device } = about()
      const report = { kind, what, place, screen: cleanScreen(screen), ...device }
      const key = [what, ...place.slice(0, 3)].join()
      const isNew = !told.has(key)
      if (kind === 'crash') last = isNew ? { id: uid(), who: account.get().me?.id ?? '', at: Date.now(), report } : last
      if (!isNew || told.size >= most) return
      told.add(key)
      if (!isAllowed()) return
      const item = kind === 'crash' ? last : { id: uid(), who: account.get().me?.id ?? '', at: Date.now(), report }
      keep([...list(), item])
      void send()
    } catch {
      // Then nobody hears about it, which is better than breaking even more.
    }
  }

  /** The next one that whoever is signed in may send. */
  function next(me) {
    const own = list().filter(({ who }) => !who || who === me.id)
    // Switched off in the meantime. What somebody wrote was meant to be sent.
    for (const item of own) if (!isAllowed() && !item.report.note) forget(item)
    return own.find((item) => list().includes(item))
  }
  async function sendAll() {
    for (;;) {
      const { me, loaded } = account.get()
      // Whether somebody wants to send reports is only known together with their ledger.
      if (!me || me.temporary || !loaded) return
      const item = next(me)
      if (!item) return
      const ago = Math.min(90 * day, Math.max(0, Math.trunc((Date.now() - item.at) / 1000)))
      try {
        await account.call('/reports', { method: 'POST', body: { ...item.report, ago } })
        if (item.id === last?.id) last = { ...last, sent: true }
      } catch (error) {
        if (!isRefused(error)) {
          pausedUntil = Date.now() + 60000
          return
        }
      }
      forget(item)
    }
  }
  const send = () =>
    (sending ??= sendAll()
      .catch(() => {})
      .finally(() => (sending = null)))

  /**
   * What somebody wrote about the crash they see. They want that to arrive, so it also goes when reports are switched
   * off. Says whether it has arrived. If not, it goes the next time.
   */
  async function explain(text) {
    const note = cleanNote(text)
    if (!last || !note) return false
    await sending
    // The crash itself may have arrived already, and must not count twice.
    const { sent, ...item } = last
    last = { ...item, id: uid(), report: { ...item.report, note, ...(sent ? { added: true } : {}) } }
    keep([...list().filter(({ id }) => id !== item.id), last])
    await send()
    return !!last.sent
  }

  account.subscribe(() => {
    const { me, loaded, offline } = account.get()
    if (me && loaded && !offline && list().length && !sending && Date.now() > pausedUntil) void send()
  })
  return { tell, explain, send, isAllowed }
}
