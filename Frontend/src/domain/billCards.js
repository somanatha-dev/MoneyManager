import { billIcons, templates } from './bills.js'
import { guessIcon } from './categories.js'
import { newest } from './model.js'

const words = [
  /electric|power|current|bescom/i,
  /wi-?fi|internet|broadband|fib(er|re)/i,
  /lpg|gas|cylinder/i,
  /rent|landlord/i,
  /water/i,
  /mobile|phone|recharge|sim\b/i,
  /subscription|netflix|prime|spotify|hotstar|youtube/i,
]

// The template that fits a typed bill name, or Custom.
export function templateFor(name) {
  const index = words.findIndex((pattern) => pattern.test(name))
  return index < 0 ? templates.length - 1 : index
}

export function billIcon(b) {
  if (!b) return 'calendar'
  if (b.template !== 7) return billIcons[b.template] || 'calendar'
  const guess = guessIcon(b.name || '')
  return guess === 'tag' ? 'calendar' : guess
}

// One card for each bill: its next unpaid date, or its paused or refill state.
export function billCards(db, items) {
  const cards = []
  for (const b of db.bills) {
    const seen = cards.find((card) => card.group === b.group)
    const live = b.status === 'ended' ? null : b
    if (seen) {
      seen.live = live || seen.live
      continue
    }
    cards.push({ group: b.group, live, tone: (cards.length % 3) + 1 })
  }
  return cards
    .map((card) => {
      const item = items.find((entry) => entry.b.group === card.group) || null
      const b = item?.b || card.live
      const paused = card.live?.status === 'paused'
      return { ...card, item, b, paused, key: [item?.key || b?.id, item?.due, paused].join('|') }
    })
    .filter((card) => card.b && (card.item || card.paused || card.b.interval === null))
    .sort((a, b) => rank(a).localeCompare(rank(b)))
}
const rank = (card) => (card.item ? card.item.due : card.paused ? '~2' : '~1')

export const payments = (db, group) => db.rows.filter((row) => row.bill?.group === group).sort(newest)
