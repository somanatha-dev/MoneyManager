// "May this person do this now?" Nothing else on the server reads the rules. What they mean is in
// Frontend/src/domain/rules.js, and both apps show what this says.
const { addOnce } = require('./counting')
const { allowedNow, numbers, periodOf, switchOf } = require('../../../Frontend/src/domain/rules.js')

const day = 86400000
/** For the numbers of the last weeks. After that only the total of each day is of use, which has nobody's name. */
const keptFor = 35 * day

/** The rules for everyone and for one person, in one trip. */
async function rulesOf(s, user) {
  const found = await s.rules.find({ _id: { $in: ['all', String(user)] } }).lean()
  const by = (id) => found.find(({ _id }) => _id === id)
  return { all: by('all'), own: by(String(user)) }
}
const idOf = (number, from, user) => `${number} ${from} ${user ?? 'all'}`

/** What one person may do today, and how much of it is used. Reports are counted in export/limit.js. */
async function allowed(s, { me, today }) {
  const rules = await rulesOf(s, me._id)
  const now = allowedNow(rules, today)
  const counted = ['answers', 'help']
  const used = await usedOf(s, counted, today, me._id)
  const left = Object.fromEntries(
    counted.map((id) => {
      const most = now.most[id]
      return [id, { most, left: Math.max(0, most - used[id]), next: periodOf(id, today).next }]
    })
  )
  return { ...now, left }
}
/** How often something was used today or this week: by one person, or by everybody together. */
async function usedOf(s, list, today, user) {
  const ids = list.map((number) => idOf(number, periodOf(number, today).from, user))
  const found = await s.usage.find({ _id: { $in: ids } }).lean()
  return Object.fromEntries(
    list.map((number, i) => [number, found.find(({ _id }) => _id === ids[i])?.used ?? 0])
  )
}

/** Counts one, unless `most` is reached. Two at once cannot both get the last one. */
async function count(s, number, from, user, most) {
  const room = { _id: idOf(number, from, user), used: { $lt: most } }
  const more = { $inc: { used: 1 } }
  const expires = new Date(Date.parse(from) + keptFor)
  const first = { number, from, expires, ...(user ? { user } : {}) }
  try {
    await s.usage.updateOne(room, { ...more, $setOnInsert: first }, { upsert: true })
    return true
  } catch (error) {
    if (error.code !== 11000) throw error
    // It is there already: either it has no room left, or somebody else made it in this very moment.
    return (await s.usage.updateOne(room, more)).matchedCount > 0
  }
}
const uncount = (s, number, from, user) =>
  s.usage.updateOne({ _id: idOf(number, from, user), used: { $gt: 0 } }, { $inc: { used: -1 } })

/**
 * Takes one of a number before the work begins. Gives back a `problem` when that is not possible: "switched" when it is
 * off, "person" when this account has had all of its own, and "day" when everybody together has.
 */
async function take(s, { me, today }, number) {
  const { switches, most, total } = allowedNow(await rulesOf(s, me._id), today)
  if (!switches[switchOf(number)].on) return { problem: 'switched' }
  const { from } = periodOf(number, today)
  if (!(await count(s, number, from, me._id, most[number]))) {
    addOnce(s, today, 'reached.' + number, me._id)
    return { problem: 'person' }
  }
  const giveBack = () => uncount(s, number, from, me._id)
  if (!(await count(s, number, from, null, total[number]))) {
    await giveBack()
    addOnce(s, today, 'full.' + number)
    return { problem: 'day' }
  }
  return {
    giveBack: async () => {
      await giveBack()
      await uncount(s, number, from, null)
    },
  }
}
/**
 * Asks the AI, and counts it only if something came of it. Somebody who stops in the middle has used it, because the AI
 * was at work already.
 */
async function counted(s, req, number, work) {
  const { problem, giveBack } = await take(s, req, number)
  if (problem) return { problem }
  let answer
  try {
    answer = await work()
    return answer
  } finally {
    if (!answer || (answer.problem && answer.problem !== 'stopped')) await giveBack()
  }
}

module.exports = { allowed, counted, rulesOf, take, usedOf }
