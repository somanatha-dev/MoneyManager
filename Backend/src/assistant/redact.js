// What someone typed, without anything that says who or where. This is all that leaves the server of their words.
const { contacts } = require('../../../Frontend/src/domain/report.js')
/** Text as a part of a search pattern that only finds itself. */
const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** `names` are the person's own name and the lenders in their ledger. */
function redact(text, names = []) {
  let clean = String(text)
  for (const [pattern, word] of contacts) clean = clean.replace(pattern, word)
  const known = names.flatMap((name) => String(name || '').split(/\s+/)).filter((name) => name.length > 2)
  if (known.length)
    clean = clean.replace(
      new RegExp(`(?<!\\p{L})(?:${known.map(escaped).join('|')})(?!\\p{L})`, 'giu'),
      'someone'
    )
  return clean.replace(/\s+/g, ' ').trim().slice(0, 600)
}

module.exports = { escaped, redact }
