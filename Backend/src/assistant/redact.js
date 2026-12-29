// What someone typed, without anything that says who or where. This is all that leaves the server of their words.
const patterns = [
  [/https?:\/\/\S+|\bwww\.\S+/gi, '[link]'],
  // Email addresses and UPI ids.
  [/[\w.+-]+@[\w.-]+/g, '[contact]'],
  [/\b[A-Z]{4}0[A-Z0-9]{6}\b/gi, '[bank]'],
  [/\b[A-Z]{5}\d{4}[A-Z]\b/gi, '[id]'],
  // Phone numbers, cards and accounts. An amount never has this many digits in a row.
  [/(?<!\d)\+?\d{1,3}[\s-]?\d{5}[\s-]?\d{5}(?!\d)/g, '[number]'],
  [/(?<!\d)\d{4}[\s-]\d{4}[\s-]\d{4}(?:[\s-]\d{1,7})?(?!\d)/g, '[number]'],
  [/(?<![\d,.])\d{9,}/g, '[number]'],
  [/\b(?:a\/c|acc(?:oun)?t|card)\s*(?:no\.?|number)?\s*[x*]*\d{3,}/gi, '[account]'],
]
/** Text as a part of a search pattern that only finds itself. */
const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** `names` are the person's own name and the lenders in their ledger. */
function redact(text, names = []) {
  let clean = String(text)
  for (const [pattern, word] of patterns) clean = clean.replace(pattern, word)
  const known = names.flatMap((name) => String(name || '').split(/\s+/)).filter((name) => name.length > 2)
  if (known.length)
    clean = clean.replace(
      new RegExp(`(?<!\\p{L})(?:${known.map(escaped).join('|')})(?!\\p{L})`, 'giu'),
      'someone'
    )
  return clean.replace(/\s+/g, ' ').trim().slice(0, 600)
}

module.exports = { escaped, redact }
