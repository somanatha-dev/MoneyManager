import { gist } from './language.js'
import { byDate, expenses, newest } from './model.js'

// The five starting categories keep a look of their own. Others store an icon and a tint, or get
// one from their name. Both fields are optional, so ledgers saved earlier need no change.
const builtIn = {
  veg: { icon: 'carrot', tint: 'veg' },
  fruit: { icon: 'apple', tint: 'fruit' },
  food: { icon: 'dining', tint: 'dining' },
  car: { icon: 'car', tint: 'car' },
  house: { icon: 'home', tint: 'rent' },
}
const tints = ['n1', 'n2', 'n3', 'n4']

// Icons for names people often use, first match wins. The AI can choose a better one where it is switched on.
const iconWords = [
  ['toy|doll|lego|teddy|kid', 'toy'],
  ['gym|fitness|yoga|workout|protein', 'gym'],
  ['book|novel|magazine|comic', 'book'],
  ['movie|cinema|film|concert|show|event|ticket', 'ticket'],
  ['medic|pharma|tablet|pill|vitamin|chemist', 'med'],
  ['doctor|hospital|clinic|dentist|health|charity|donat|temple', 'heart'],
  ['cloth|shirt|dress|jean|laundry|fashion|tailor|uniform', 'shirt'],
  ['gift|present', 'gift'],
  ['pet|dog|cat|vet', 'paw'],
  ['petrol|diesel|fuel|bike service', 'fuel'],
  ['school|college|course|tuition|fee|exam|class', 'school'],
  ['coffee|tea|chai|juice|drink', 'cup'],
  ['game|gaming|xbox|playstation|steam', 'game'],
  ['trip|travel|flight|holiday|vacation|hotel|tour', 'plane'],
  ['hair|salon|barber|parlour|spa|beauty', 'cut'],
  ['music|spotify|guitar|piano', 'music'],
  ['grocer|supermarket|kirana|milk|household', 'basket'],
  ['plant|garden|flower|nursery', 'leaf'],
  ['furnit|sofa|table|chair|decor|curtain', 'sofa'],
  ['jewel|gold|ring|watch', 'gem'],
  ['birthday|party|cake|wedding|celebrat', 'cake'],
  ['repair|plumb|electrician|hardware|service|mainten', 'tool'],
  ['laptop|computer|gadget|electronic|software', 'laptop'],
  ['netflix|subscription|prime|hotstar|stream|tv|cable', 'tv'],
  ['cricket|football|sport|badminton|swim|tennis', 'ball'],
  ['shoe|sandal|sneaker|slipper', 'shoe'],
  ['phone|mobile|recharge|sim', 'phone'],
  ['electric|power|current', 'bolt'],
  ['internet|wifi|wi-fi|broadband', 'wifi'],
  ['gas|lpg|cylinder', 'gas'],
  ['water', 'drop'],
  ['pen|pencil|paper|station|print', 'edit'],
  ['insur|premium|policy', 'shield'],
  ['loan|emi|bank|tax|fine|credit', 'bank'],
  ['maid|cook|help|salary|friend|family', 'user'],
  ['rent|house|society', 'home'],
  ['baby|diaper|infant', 'baby'],
  ['bicycle|bike|cycle|scooter', 'bike'],
  ['camera|photo', 'camera'],
  ['key|locker', 'key'],
  ['bed|mattress|pillow|sleep', 'bed'],
  ['paint|craft|art|draw', 'brush'],
  ['umbrella|rain|monsoon', 'umbrella'],
  ['office|work|business', 'briefcase'],
  ['visa|passport|abroad', 'globe'],
  ['parcel|courier|delivery|moving', 'box'],
  ['pooja|candle|puja|festival|incense', 'flame'],
  ['prize|contest|award', 'trophy'],
  ['glasses|spectacle|lens|optic', 'glasses'],
  ['lamp|bulb|light', 'bulb'],
  ['wine|beer|alcohol|pub|bar', 'glass'],
  ['fish|meat|chicken|mutton|egg', 'fish'],
]
// Everyday words that belong to a starting category.
const synonyms = [
  ['auto|cab|taxi|uber|ola|rapido|metro|bus|train|ride|toll|parking', 'car'],
  ['lunch|dinner|breakfast|restaurant|food|swiggy|zomato|pizza|snack|takeaway|biryani|ice cream|cafe', 'food'],
  ['banana|mango|orange|grape|melon', 'fruit'],
  ['sabzi|veg|vegg|vegetable|onion|tomato|potato', 'veg'],
  ['landlord', 'house'],
]
/** Every picture a category can have, with what it stands for. */
export const pictures = Object.fromEntries([
  ...Object.values(builtIn).map(({ icon }) => [icon, icon]),
  ...iconWords.map(([words, icon]) => [icon, words.split('|').slice(0, 2).join(', ')]),
  ['tag', 'anything else'],
])
const spareIcons = ['gift', 'heart', 'ball', 'book', 'game', 'tag', 'cup']

// Longer words also match their endings, so "medic" finds medicine. Short ones must stand alone, or
// "pet" would claim petrol.
const pattern = (words) =>
  words
    .split('|')
    .map((word) => (word.length > 3 ? word : word + 's?\\b'))
    .join('|')
const matcher = ([words, result]) => [new RegExp('(^|\\s)(' + pattern(words) + ')'), result]
const [icons, meanings] = [iconWords, synonyms].map((list) => list.map(matcher))
const lookup = (list, text) => list.find(([words]) => words.test(text.trim().toLowerCase()))?.[1]
const tintFor = (id) => tints[[...id].reduce((n, c) => n + c.charCodeAt(0), 0) % tints.length]

export const guessIcon = (name) => lookup(icons, name) || builtIn[lookup(meanings, name)]?.icon || 'tag'

export function categoryLook(cat) {
  if (!cat) return { icon: 'tag', tint: 'rent' }
  const known = builtIn[cat.id]
  return {
    icon: cat.icon || known?.icon || guessIcon(cat.name),
    tint: cat.tint || known?.tint || tintFor(cat.id),
  }
}

// Icons offered beside the current one when someone wants a different picture.
export function iconChoices(name, current, count = 6) {
  return [...new Set([current, guessIcon(name), ...spareIcons].filter(Boolean))].slice(0, count)
}

// Most entries first. The newest entry settles a tie. Categories without entries come last.
export function rankCategories(db) {
  const stats = new Map()
  for (const row of [...expenses(db.rows)].sort(newest)) {
    const seen = stats.get(row.cat)
    if (seen) seen.count += 1
    else stats.set(row.cat, { count: 1, last: row.date + row.time })
  }
  return db.cats
    .filter((cat) => !cat.archived)
    .map((cat) => ({ ...cat, count: 0, last: '', ...stats.get(cat.id) }))
    .sort((a, b) => b.count - a.count || byDate(b.last, a.last))
}

/** Two rows of five on the form for an entry. */
export const fewCategories = 10
/**
 * The ones that were used last, the newest first. Entries are kept in the order in which they were saved, so one for last
 * week counts as just now. Paying a bill chooses nothing, so it does not count. Then come those without an entry, and the
 * newest of them always has a place: somebody has just made it.
 */
export function recentCategories(db, count = fewCategories) {
  const open = new Map(db.cats.filter((cat) => !cat.archived).map((cat) => [cat.id, cat]))
  const used = new Set()
  for (let i = db.rows.length - 1; i >= 0 && used.size < open.size; i--) {
    const { type, cat, bill } = db.rows[i]
    if (type === 'expense' && !bill && open.has(cat)) used.add(cat)
  }
  const paid = new Set(db.rows.filter(({ bill }) => bill).map(({ cat }) => cat))
  const unused = [...open.values()].filter(({ id }) => !used.has(id))
  const own = unused.filter(({ id }) => !builtIn[id]).reverse()
  const fresh = own.find(({ id }) => !paid.has(id))
  const rest = [...own, ...unused.filter(({ id }) => builtIn[id])]
  const all = [...[...used].map((id) => open.get(id)), ...rest]
  const shown = all.slice(0, count)
  return !fresh || shown.includes(fresh) ? shown : [...shown.slice(0, -1), fresh]
}

/**
 * The same ones while a form is open. None moves below somebody's finger: a category that was used in the meantime only
 * takes the place of the one that it pushed out.
 */
export function keepPlaces(before, now) {
  const fresh = now.filter((id) => !before.includes(id))
  return [...before.map((id) => (now.includes(id) ? id : fresh.shift())), ...fresh].filter(Boolean)
}

// Existing categories for typed text: a matching name first, then a word that means the same.
export function matchCategories(db, text) {
  const word = text.trim().toLowerCase()
  if (!word) return []
  const same = lookup(meanings, word)
  const named = (cat) =>
    cat.name
      .toLowerCase()
      .split(/\s+/)
      .some((part) => part.startsWith(word))
  return rankCategories(db)
    .filter((cat) => cat.name.toLowerCase().startsWith(word) || named(cat) || cat.id === same)
    .slice(0, 2)
}

export const exactCategory = (db, text) =>
  db.cats.find((cat) => !cat.archived && cat.name.toLowerCase() === text.trim().toLowerCase())

export function newCategory(db, id, name, icon) {
  const title = name.trim().replace(/\s+/g, ' ')
  const own = db.cats.filter((cat) => !builtIn[cat.id]).length
  return {
    id,
    name: title.charAt(0).toUpperCase() + title.slice(1),
    level: 1,
    icon: icon || guessIcon(title),
    tint: tints[own % tints.length],
  }
}

/** What a new category for these words is called. It drops what only makes a sentence of them. */
export const nameFrom = (text) => gist(text) || text.trim()
/** A category is a word or two for many entries. Anything longer is a note about one of them. */
export const fitsAsName = (name) => name.length <= 24 && name.split(' ').length <= 3

// "450 toys" or "toys 450" becomes an amount and a description.
export function parseQuick(text) {
  const match = text.replaceAll(',', '').match(/(?:^|\s)₹?\s*(\d+(?:\.\d{1,2})?)(?=\s|$)/)
  return {
    amount: match?.[1] || '',
    words: text
      .replaceAll(',', '')
      .replace(match?.[0] ?? '', ' ')
      .replace(/\s+/g, ' ')
      .trim(),
  }
}

// Adds a category the ledger does not have yet. Known ones are left alone.
export const withCategory = (db, category) =>
  !category || db.cats.some((cat) => cat.id === category.id) ? db : { ...db, cats: [...db.cats, category] }
