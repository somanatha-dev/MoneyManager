// What the AI remembers of someone: their last five questions of today, with the answers. Every new day starts empty.
// The chats that a person keeps are the memory, so a deleted chat is forgotten at once. Nothing is stored twice.
const { redact } = require('./redact')
const { plain } = require('./parts')

const most = 5
/** Someone who does not keep chats has a memory all the same, but only in this process. */
const people = 500

const dayOf = (today) => new Date(today + 'T00:00:00+05:30')
const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function createMemory(s) {
  const unsaved = new Map()
  const placeOf = (req) => `${req.me._id} ${req.ledger._id}`

  /** Only for someone who does not keep chats. */
  function remember(req, question, answer) {
    const place = placeOf(req)
    const { today, list = [] } = unsaved.get(place) || {}
    unsaved.delete(place)
    unsaved.set(place, {
      today: req.today,
      list: [...(today === req.today ? list : []), { question, answer }].slice(-most),
    })
    if (unsaved.size > people) unsaved.delete(unsaved.keys().next().value)
  }

  /** An answer can name an entry. The AI never gets descriptions of entries, so they are taken out here too. */
  function withoutEntries(text, db) {
    const known = new Set(
      [...db.cats, ...db.bills, ...(db.goals || [])].map(({ name }) => name.toLowerCase())
    )
    const notes = [...new Set(db.rows.map(({ note }) => note?.trim()))]
      .filter((note) => note?.length > 2 && !known.has(note.toLowerCase()) && text.includes(note))
      .sort((a, b) => b.length - a.length)
    if (!notes.length) return text
    return text.replace(
      new RegExp(`(?<![\\p{L}\\d])(?:${notes.map(escaped).join('|')})(?![\\p{L}\\d])`, 'gu'),
      'an entry'
    )
  }

  /** Oldest first. `names` are those that must not leave the server. */
  async function recall(req, db, names) {
    const kept = await s.turns
      .find({ owner: req.me._id, ledger: req.ledger._id, state: 'done', at: { $gte: dayOf(req.today) } })
      .sort({ at: -1 })
      .limit(most * 2)
      .select('at question answer.text answer.options')
      .lean()
    const here = unsaved.get(placeOf(req))
    const list = [...kept.reverse(), ...(here?.today === req.today ? here.list : [])]
    // An answer with options asked something back, so there is nothing in it to remember.
    const told = list.filter(({ question, answer }) => question && answer?.text && !answer.options)
    return told.slice(-most).map(({ question, answer }) => ({
      question: redact(question, names).slice(0, 160),
      answer: redact(withoutEntries(plain(answer.text), db), names).slice(0, 260),
    }))
  }
  return { remember, recall }
}

module.exports = { createMemory }
