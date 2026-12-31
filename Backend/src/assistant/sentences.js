// Checks sentences from the AI. It writes `{id}` where a figure belongs, and the figure is filled in here from our
// own numbers. A sentence that says anything we cannot check is left out.
const { ranksHold } = require('./ranks')

const forbidden = /[\d₹$€£%<>`*_#[\]|\\]|https?:|www\.|\bRs\b|\brupees?\b/i
/** Words that are figures too. */
const amounts =
  /\b(?:hundreds?|thousands?|lakhs?|crores?|percent|per cent|doubled|tripled|halved|twice as|thrice|half (?:of )?(?:your|the)|(?:a|one) (?:third|quarter) of)\b/i
/** In an explanation of given figures there is no reason to count anything. */
const counting =
  /\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|dozen|twenty|thirty|forty|fifty|half|third|quarter|double|triple|twice|zero)\b/i
const pushy =
  /\b(?:you (?:should|must|need to|have to|ought)|i (?:recommend|advise)|guarantee\w*|definitely|(?:buy|invest in|put (?:\w+ ){1,3}(?:in|into)) (?:stocks?|shares?|mutual funds?|crypto\w*|bitcoin|gold|an? sip|index funds?|bonds?))\b/i
const guessing =
  /\b(?:maybe|perhaps|possibly|probably|likely|might|may|could|seems?|suggests?|because|due to|reason)\b/i
const goingUp =
  /\b(?:up|rose|risen|rises?|grew|grow\w*|increas\w*|more|higher|extra|gain\w*|climb\w*|added|jump\w*)\b/i
const goingDown =
  /\b(?:down|fell|fall\w*|drop\w*|decreas\w*|less|lower|fewer|reduc\w*|shrank|shrunk|declin\w*|saved?)\b/i
const lastTime = /\b(?:last|previous|earlier) (?:month|week|year|time)\b|\bbefore\b/i
const thisTime = /\b(?:this (?:month|week|year)|so far|now)\b/i
/** Something about this person's money. Without a figure it cannot be checked. */
const claims =
  /\b(?:you(?:'ve| have| often| usually| always| mostly)? (?:spent|spend|earned|earn|owe|kept|saved|paid|borrowed|bought)|your (?:[\w&]+ ){0,3}(?:spending|income|salary|cash|balance|bills?|debt|savings|costs?|habits?) (?:is|are|was|were|has|have|rose|fell|grew|went|look\w*|seems?))\b/i
const careful = /\b(?:if|could|can|might|may|would|when|whenever|cannot|not|no)\b/i
/** Nobody knows what "it" is when the sentence before is gone. */
const leaning = /^(?:it|its|that|these|those|they|this(?! (?:month|week|year|time)))\b/i

/** An amount stays apart from the words, so that hiding amounts hides it too. */
const show = (fact) =>
  fact.amount != null
    ? { money: fact.amount }
    : fact.percent != null
      ? fact.percent + '%'
      : String(fact.count)
const join = (parts) =>
  parts.reduce((all, part) => {
    if (part === '') return all
    if (typeof part === 'string' && typeof all.at(-1) === 'string')
      return [...all.slice(0, -1), all.at(-1) + part]
    return [...all, part]
  }, [])

/** Whether the words around a figure say what the figure says. */
function fits({ name, direction, when, terms }, [before, after], subjects) {
  const useful = (part) =>
    [goingUp, goingDown, lastTime, thisTime].some((words) => words.test(part)) ||
    subjects.some((x) => part.toLowerCase().includes(x))
  // The words that belong to a figure stand before it, or after it when nothing useful does.
  const near = useful(before) ? before : after
  if (direction === 'up' && goingDown.test(near) && !goingUp.test(near)) return false
  if (direction === 'down' && goingUp.test(near) && !goingDown.test(near)) return false
  const around = before + ' ' + after
  if (when === 'now' && lastTime.test(around) && !thisTime.test(around)) return false
  if (when === 'before' && thisTime.test(around) && !lastTime.test(around)) return false
  const said = subjects.filter((x) => near.toLowerCase().includes(x))
  // What was worked out here can be about anything. Its sum is shown next to it.
  return !!terms || !said.length || said.some((x) => name.toLowerCase().includes(x))
}

/**
 * `list` has `{ text, certain }`, `known` is a Map of figures by id. `strict` is for explanations: every sentence
 * needs a figure, and nothing may be counted in words.
 */
function readSentences(list, known, { strict = false } = {}) {
  const subjects = [...new Set([...known.values()].map(({ subject }) => subject).filter(Boolean))]
  let lost = false
  return list.flatMap(({ text, certain, ...rest }) => {
    const pieces = text
      .replace(/\s+/g, ' ')
      .trim()
      .split(/\{(\w+)\}/)
    const words = pieces.filter((_, i) => i % 2 === 0)
    const ids = pieces.filter((_, i) => i % 2 === 1)
    const plain = words.join(' ')
    if (!/\p{L}/u.test(plain) || /[{}]/.test(plain) || ids.some((id) => !known.has(id))) return []
    if (forbidden.test(plain) || amounts.test(plain) || pushy.test(plain)) return []
    if (strict ? !ids.length || counting.test(plain) || plain.length > 260 : false) return []
    if (!ids.length && claims.test(plain) && !careful.test(plain)) return []
    const clause = (part, at) => part.split(/[,;.]|\bwhile\b|\bbut\b/).at(at)
    if (!ids.every((id, i) => fits(known.get(id), [clause(words[i], -1), clause(words[i + 1], 0)], subjects)))
      return []
    lost = !ranksHold(pieces, known, subjects) || (lost && leaning.test(plain.trim()))
    if (lost) return []
    const parts = join(pieces.map((piece, i) => (i % 2 ? show(known.get(piece)) : piece)))
    return [{ ...rest, parts, ids, possible: !certain || (strict && guessing.test(plain)) }]
  })
}

module.exports = { readSentences, show, join }
