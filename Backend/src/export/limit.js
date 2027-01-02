// A few reports a week for each person, from Monday to Sunday in India. How many is for the super admin to say, see
// services/allowed.js. Room is taken before the work begins, so that two taps at once cannot get more.
const { randomUUID } = require('node:crypto')
const { clock, label, shift, weekStart } = require('../../../Frontend/src/domain/model.js')
const { numbers } = require('../../../Frontend/src/domain/rules.js')
const { check } = require('../middlewares/access')

const usual = numbers.reports.most
const day = 86400000
/** The same time again, maybe as the other kind of file or because the first one got lost. */
const freeFor = day

const dayOf = (date) => clock(date.getTime()).slice(0, 10)
/** Of what was made: this week, and what does not count again. */
function stateOf(made, most, now) {
  const today = dayOf(new Date(now))
  const monday = weekStart(today)
  const again = made.filter(({ at }) => now - at < freeFor)
  const used = made.filter(({ at }) => dayOf(at) >= monday).length
  return {
    used,
    left: Math.max(0, most - used),
    most,
    next: shift(monday, 7),
    again: again.map(({ from, to }) => ({ from, to })),
  }
}
/** Older ones say nothing about this week. */
const recent = (made = [], now) => made.filter(({ at }) => now - at < 8 * day)

const read = async (s, user, { most = usual, now = Date.now() } = {}) =>
  stateOf(recent((await s.exports.findById(user).lean())?.made, now), most, now)

/** Takes room for one, or says when there is some again. `giveBack` is for when no file came of it. */
async function take(s, user, { from, to }, { most = usual, now = Date.now() } = {}) {
  const id = randomUUID()
  const isNew = await s.transaction(async (session) => {
    const made = recent((await s.exports.findById(user).session(session).lean())?.made, now)
    const { left, next, again } = stateOf(made, most, now)
    if (again.some((x) => x.from === from && x.to === to)) return false
    const when = label(next, { weekday: 'long', day: 'numeric', month: 'long' })
    check(
      left,
      `You have had ${most === 1 ? 'your report' : `your ${most} reports`} for this week. There are new ones from ${when} on.`,
      409,
      'EXPORT_LIMIT'
    )
    await s.exports.replaceOne(
      { _id: user },
      { made: [...made, { id, from, to, at: new Date(now) }] },
      { upsert: true, session }
    )
    return true
  })
  return {
    giveBack: async () => isNew && s.exports.updateOne({ _id: user }, { $pull: { made: { id } } }),
  }
}

module.exports = { read, take }
