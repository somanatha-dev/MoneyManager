// Remembers answers for a while, in this process only. The key always starts with the ledger and its revision,
// so an answer never outlives the figures it is about and never reaches another person.
const { createHash } = require('node:crypto')

const hour = 3600000

function createCache({ most = 200, life = 6 * hour, now = Date.now } = {}) {
  const kept = new Map()
  const running = new Map()
  const keyOf = (parts) => createHash('sha256').update(JSON.stringify(parts)).digest('base64')
  /** Gives the remembered answer, waits for the same question that is already on its way, or asks. */
  return async function once(parts, ask) {
    const key = keyOf(parts)
    const old = kept.get(key)
    if (old?.until > now()) return { ...old.answer, cached: true }
    if (running.has(key)) return running.get(key)
    const asked = ask().finally(() => running.delete(key))
    running.set(key, asked)
    const answer = await asked
    if (answer.problem) return answer
    kept.delete(key)
    kept.set(key, { answer, until: now() + life })
    if (kept.size > most) kept.delete(kept.keys().next().value)
    return answer
  }
}

module.exports = { createCache }
