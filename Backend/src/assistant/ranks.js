// Whether "the most" and "the cheapest" are true. AI sees many figures at once and has called the second most expensive
// month the first one, with the right amount. So our own code says which place a figure has among those of its `kind`,
// and a sentence may only say that. `place` 1 is the largest, `edge` is "last" for the smallest, or "side" for the
// largest change in its own direction. `whole` is what a figure is a part of, for "most of it".

const high = 'most|highest|largest|biggest|greatest|costliest|dearest|priciest|top|main|peak|maximum'
const low = 'least|lowest|smallest|cheapest|minimum'
const anyRank = new RegExp(`\\b(?:(${high})|(?:${low}))\\b`, 'gi')
/** These say nothing about which figure is larger. */
const harmless = new RegExp(
  [
    '\\bat (?:the )?(?:very )?(?:most|least)\\b',
    '\\bthe (?:most|least) (?:you|that) (?:can|could|may)\\b',
    '\\bmost (?:recent|recently|likely|people|useful|important|helpful|effective|practical)\\b',
    '\\bmost (?:days|weeks|months|evenings|weekends)\\b',
    '\\b(?:helps?|matters?) (?:you )?(?:the )?most\\b',
    `\\b(?:${high}|${low}) (?:[\\w-]+ )?(?:ways?|options?|choices?|steps?|ideas?)\\b`,
    '\\bon top of\\b|\\btop[- ]ups?\\b',
  ].join('|'),
  'gi'
)
const costs = '(?:expense|cost|categor|spending|purchase|month|day|bill|change|rise|increase|fall|drop)\\w*'
/** Without a figure beside it, this is still said about this person, and nobody can check it. */
const claimed = new RegExp(
  `\\byour (?:[\\w&-]+ )?(?:${high}|${low}) (?:[\\w-]+ ){0,2}${costs}|\\b(?:is|was|are|were|rose|fell|grew|changed|costs?|spend|spent|took|takes)\\b[^,;.]*\\b(?:${high}|${low})\\b`,
  'i'
)
const changing =
  /\b(?:chang|rose|rise|risen|rising|grew|grow|increas|jump|climb|fell|fall|drop|decreas|declin)\w*/i
const upOrDown = /\b(?:up|down|more|less|higher|lower)\b/i
const except =
  /\b(?:after|besides|apart from|aside from|other than|except(?: for)?|excluding|not counting|without|next to|behind)\b([^,;.\u0001]*)/gi
const free = /\b(?:everyday|day-to-day|flexible|variable|non-essential|discretionary)\b/i
const several = new RegExp(
  '^\\s+(?:[\\w-]+\\s+){0,2}?(?:categories|expenses|costs|purchases|months|changes|rises|increases|falls|drops|items|areas|parts)\\b',
  'i'
)
const clauses = /[,;.:]|\b(?:while|but|and|because|since|so|which|although|though)\b/i
const ofIncome = /\bmost of (?:[\w'’]+ ){0,2}(?:income|salary|earnings|pay)\b/i

const blank = (words) => ' '.repeat(words.length)
const plainWords = (text) => ` ${text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ')}`
const mentions = (text, subject) => !!subject && plainWords(text).includes(plainWords(subject))
/** "c4" for "c4Share" and "c4Change", because all of them are about the same category. */
const about = ({ id = '' }) => id.replace(/(?:Share|Count|Each|Before|Income|Change)$/, '')
/** The part of the sentence around one place in it, up to the next comma or "but". */
const clauseAt = (text, at, length) =>
  text.slice(0, at).split(clauses).at(-1) +
  text.slice(at, at + length) +
  text.slice(at + length).split(clauses)[0]

/** Whether the figures beside "most of" are more than half of it, alone or together. */
function isMost(text, places, known) {
  const at = text.search(/\bmost of\b/i)
  const income = ofIncome.test(text) && (known.get('earned')?.amount || NaN)
  const portion = (fact) => {
    if (fact.percent != null) {
      const { id = '' } = fact.terms?.[1] ?? fact
      return !income || /^(?:spentShare|keptShare|c\d+Income|earned)$/.test(id) ? fact.percent / 100 : 0
    }
    const value = fact.amount ?? fact.count
    if (income) return fact.amount != null ? value / income : 0
    return fact.whole > 0 ? value / fact.whole : 0
  }
  const all = [...places]
    .sort((a, b) => Math.abs(a.at - at) - Math.abs(b.at - at))
    .flatMap(({ fact }) => (fact.percent == null && fact.terms ? fact.terms : [fact]))
    .filter((fact) => portion(fact) > 0)
  if (!all.length) return false
  if (portion(all[0]) > 0.5) return true
  // Several categories count together, and an amount and its share are the same thing twice.
  const alike = new Map(
    all.filter(({ kind }) => kind && kind === all[0].kind).map((fact) => [about(fact), portion(fact)])
  )
  return [...alike.values()].reduce((sum, value) => sum + value, 0) > 0.5
}

/** Whether one word such as "largest" is true for the figure that it is about. */
function wordHolds({ index, 0: word, 1: isHigh }, text, places, known) {
  const clause = clauseAt(text, index, word.length)
  const [before, after] = [text.slice(0, index), text.slice(index + word.length)]
  const wanted = /^[\s-]+(?:often|frequent)/i.test(after) ? 'Count' : changing.test(clause) ? 'Change' : ''
  /** "Fruit rose the most, to {c5}" is about how it changed, and not about its amount. */
  const meant = (fact) => {
    const kind = { Count: 'count', Change: 'change' }[wanted]
    return !kind || fact.kind === kind ? fact : known.get(about(fact) + wanted)
  }
  const ranked = places
    .flatMap(({ at, fact }) => (fact.terms ?? [fact]).map((own) => ({ at, fact: meant(own) })))
    .filter(({ fact }) => fact?.place)
    .sort((a, b) => Math.abs(a.at - index) - Math.abs(b.at - index))
  if (!ranked.length) return false
  const alike = [...known.values()].filter(({ kind, subject }) => subject && kind === ranked[0].fact.kind)
  const named = alike.filter(({ subject }) => mentions(clause.replace(except, ''), subject))
  const holds = (fact) => {
    if (named.length && !named.some(({ subject }) => subject === fact.subject)) return false
    const nth = /\b(second|third|next)[\s-]+$/i.exec(before)?.[1].toLowerCase()
    if (!isHigh) return !nth && fact.edge === 'last'
    const left = [...text.matchAll(except)].map(([, what]) => what).join(' ')
    let { place } = fact
    if (fact.kind === 'category' && (free.test(clause) || /\b(?:bills?|fixed|regular)\b/i.test(left)))
      place = fact.freePlace
    else
      place -= new Set(
        alike.filter((x) => x.place < fact.place && mentions(left, x.subject)).map(({ subject }) => subject)
      ).size
    if (nth) return place === (nth === 'third' ? 3 : 2)
    if (/\b(?:one of|among|some of)\s+(?:the|your|its)\s+$/i.test(before)) return place <= 3
    if (/\b(?:two|three|four)\s+$/i.test(before) || several.test(after)) {
      const group = new Map(
        ranked.filter((x) => x.fact.kind === fact.kind).map((x) => [about(x.fact), x.fact.place])
      )
      return [...group.values()].every((own) => own <= group.size)
    }
    return (
      place === 1 || (fact.edge === 'side' && (wanted || upOrDown.test(text)) && !/\bchang/i.test(clause))
    )
  }
  // A result was worked out from two figures, and one of them is meant.
  return ranked.filter(({ at }) => at === ranked[0].at).some(({ fact }) => holds(fact))
}

/**
 * `pieces` is a sentence that was cut at its figures: words, an id, words, and so on. `known` has the figures by id, and
 * `subjects` what this person spends on.
 */
function ranksHold(pieces, known, subjects) {
  // Every figure becomes one sign that no sentence has, so that distances can be counted.
  const places = []
  let text = ''
  pieces.forEach((piece, i) => {
    if (i % 2) places.push({ at: text.length, fact: known.get(piece) })
    text += i % 2 ? '\u0001' : piece
  })
  const mostOf = /\bmost of\b/gi
  if (mostOf.test(text)) {
    if (places.length ? !isMost(text, places, known) : /\bmost of your\b/i.test(text)) return false
    text = text.replace(mostOf, blank)
  }
  text = text.replace(harmless, blank)
  const found = [...text.matchAll(anyRank)]
  if (places.length) return found.every((word) => wordHolds(word, text, places, known))
  if (!found.length || /\bif\b/i.test(text) || !claimed.test(text)) return true
  return !/\byour\b/i.test(text) && !subjects.some((subject) => mentions(text, subject))
}

/** Which place `value` has among `all` of its kind. Nothing has no place. */
function placeOf(kind, value, all) {
  if (!(value > 0)) return {}
  const place = 1 + all.filter((other) => other > value).length
  const last = place > 1 && !all.some((other) => other > 0 && other < value)
  return { kind, place, ...(last ? { edge: 'last' } : {}) }
}
/** The same for a change. `all` are the changes with their signs. */
function placeOfChange(gap, all) {
  if (!gap) return {}
  const { place } = placeOf('change', Math.abs(gap), all.map(Math.abs))
  const side = place > 1 && !all.some((other) => other > 0 === gap > 0 && Math.abs(other) > Math.abs(gap))
  return { kind: 'change', place, ...(side ? { edge: 'side' } : {}) }
}

/**
 * Adds the places to the figures of an explanation. This has to happen before any of them is left out because of a name
 * in it: the second largest is not the largest just because the largest stays here.
 */
function withPlaces(facts) {
  const find = (...ids) => facts.find(({ id }) => ids.includes(id))
  const signed = ({ amount, direction }) => (direction === 'down' ? -amount : amount)
  const parts = facts.filter(({ id }) => /^part\d+$/.test(id))
  const moving = facts.some(
    ({ id, direction }) => direction && /^(?:part\d+|income|everyday|bills)$/.test(id)
  )
  if (moving) {
    const own = parts.length ? parts : facts.filter(({ id }) => /^(?:income|everyday|bills)$/.test(id))
    const all = own.map(signed)
    const total = find('total', 'spent', 'kept')
    // More spending leaves less, so it goes against what is kept.
    const against = (id) => total?.id === 'kept' && id !== 'income'
    const adds = ({ id, direction = 'up' }) => (direction === total?.direction) !== against(id)
    return facts.map((fact) => ({
      ...fact,
      ...(own.includes(fact) ? placeOfChange(signed(fact), all) : {}),
      ...(/^(?:part\d+|income|everyday|bills|single)$/.test(fact.id) && adds(fact)
        ? { whole: total?.amount }
        : {}),
    }))
  }
  const own = parts.length
    ? parts
    : facts.filter(({ id }) => /^(?:bills|loans|goals|usual|everyday)$/.test(id))
  const all = own.map(({ amount }) => amount)
  const whole = (parts.length ? find('everyday') : find('limit', 'cash'))?.amount
  return facts.map((fact) =>
    own.includes(fact)
      ? { ...fact, ...placeOf(parts.length ? 'category' : 'part', fact.amount, all), whole }
      : fact
  )
}

module.exports = { placeOf, placeOfChange, ranksHold, withPlaces }
