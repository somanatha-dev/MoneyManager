// Which category a description belongs to. What someone asked to remember comes first, then their own history,
// then plain words. It never guesses for a shop that sells everything.
import { matchCategories } from './categories.js'
import { readCategories, tidy } from './language.js'
import { expenses } from './model.js'

const wordsIn = (text) =>
  tidy(text)
    .replace(/[^\p{L}\p{M}]+/gu, ' ')
    .split(' ')
    .filter((word) => word.length > 1 && !/^(?:kg|kgs|gm|gms|ml|ltr|pcs|rs|inr)$/.test(word))
    .join(' ')
// Most descriptions come again and again, and a phone needs long for each.
const seen = new Map()
/** The words of a description, without numbers and signs. "2 kg Whey-Protein" and "whey protein" are the same. */
export function words(text) {
  const known = seen.get(text)
  if (known !== undefined) return known
  if (seen.size >= 2000) seen.clear()
  const found = wordsIn(text)
  seen.set(text, found)
  return found
}
const within = (text, part) => (' ' + text + ' ').includes(' ' + part + ' ')

const everything =
  /\b(amazon|flipkart|meesho|myntra|ajio|snapdeal|jiomart|dmart|walmart|blinkit|zepto|instamart|paytm|phonepe|gpay|google pay|upi|cash|card|atm|online|shopping|market)\b/

// Ordinary things, and what a category for them is usually called. Only used when there is such a category.
const things = [
  [
    /\b(?:milk|curd|paneer|bread|eggs?|rice|atta|flour|dal|oil|sugar|salt|spices?|biscuits?|kirana|soap|detergent)\b/,
    /grocer|household|kitchen/i,
  ],
  [
    /\b(?:medicines?|tablets?|pharmacy|chemist|doctor|clinic|hospital|dentist|gym|yoga|workout)\b/,
    /health|fitness|medic/i,
  ],
  [/\b(?:movies?|cinema|concert|netflix|spotify|hotstar|games?)\b/, /entertain|movie|fun|leisure|subscription/i],
  [/\b(?:shirts?|jeans|shoes?|dress|clothes|saree|kurta)\b/, /cloth|fashion|shopping/i],
  [/\b(?:petrol|diesel|fuel)\b/, /fuel|petrol|transport|travel/i],
  [/\b(?:teas?|chai|coffees?|juices?|snacks?)\b/, /cafe|coffee|snack|dining|food/i],
  [/\b(?:tuition|school|college|course|books?)\b/, /educat|school|book|study/i],
]

/** The remembered pattern a description matches. The longest one wins. */
export function remembered(db, note) {
  const text = words(note)
  if (!text) return null
  return (
    (db.hints || [])
      .filter((hint) => within(text, hint.words))
      .sort((a, b) => b.words.length - a.words.length)
      .find((hint) => db.cats.some((cat) => cat.id === hint.cat && !cat.archived)) || null
  )
}

/** The words to remember for a category that someone chose by hand, or '' when they lead to it already. */
export function toRemember(db, note, cat) {
  const pattern = words(note).split(' ').slice(0, 3).join(' ')
  const category = db.cats.find(({ id }) => id === cat)
  if (!pattern || !category || words(category.name) === pattern) return ''
  return suggestCategory(note, db)?.cat === cat ? '' : pattern
}

/**
 * `{ cat, source }` when it is clear, `{ source }` when the person should choose, or null when there is nothing
 * to go by. A null is the only case worth asking the AI about.
 */
export function suggestCategory(note, db) {
  const text = words(note)
  if (!text) return null
  const open = (id) => db.cats.find((cat) => cat.id === id && !cat.archived)
  const hint = remembered(db, note)
  if (hint) return { cat: hint.cat, source: `Remembered for “${hint.words}”`, hint }

  const shop = everything.exec(text)?.[1]
  const alike = expenses(db.rows).filter((row) => words(row.note || '') === text && open(row.cat))
  if (alike.length >= 2 && !shop) {
    const counts = Map.groupBy ? Map.groupBy(alike, (row) => row.cat) : groupBy(alike)
    const [cat, rows] = [...counts].sort((a, b) => b[1].length - a[1].length)[0]
    if (rows.length / alike.length >= 0.8) return { cat, source: `Used for this ${rows.length} times before` }
  }
  const named = readCategories({ cats: db.cats.filter((cat) => !cat.archived) }, text)
  if (named?.cats.length === 1) return { cat: named.cats[0], source: 'Matches the name' }
  if (shop) return { source: `${shop[0].toUpperCase() + shop.slice(1)} can be anything. Choose what you bought.` }
  const known = text.split(' ').flatMap((word) => (word.length > 2 ? matchCategories(db, word).slice(0, 1) : []))[0]
  if (known) return { cat: known.id, source: 'Known word' }
  const kind = things.find(([thing]) => thing.test(text))?.[1]
  const fit = kind && db.cats.filter((cat) => !cat.archived && kind.test(cat.name))
  return fit?.length === 1 ? { cat: fit[0].id, source: 'Known word' } : null
}
function groupBy(rows) {
  const groups = new Map()
  for (const row of rows) groups.set(row.cat, [...(groups.get(row.cat) || []), row])
  return groups
}
