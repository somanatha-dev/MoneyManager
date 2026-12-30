// A forgotten password. A six-digit code goes to the email address in the account, and the right code lets that person
// choose a new password. Nobody learns from the answers whether an address has an account.
const { randomInt } = require('node:crypto')
const { mobile } = require('../../../Frontend/src/domain/people.js')
const { check } = require('../middlewares/access')
const { active, hash, issue, matches } = require('./identity')

const minute = 60000,
  day = 1440 * minute
/** A new code once a minute and five times a day, so that nobody can flood an inbox. It works for ten minutes and five guesses. */
const limits = { wait: minute, perDay: 5, lasts: 10 * minute, tries: 5 }
const wrong = 'That code is wrong or too old. Check it, or ask for a new one.'

const find = (s, email) => s.users.findOne({ email, ...active }).lean()
const isOpen = (code) => code?.until > new Date() && code.tries < limits.tries

/**
 * Makes a code and counts it, before it is sent, so that two requests at once do not send two. Without a `code` it is too
 * soon for another one, and `wait` says for how many seconds, or `problem` says that there were too many today.
 * `list` is where this kind of code is kept. With `eager`, one that can no longer be used does not have to be waited for.
 */
async function makeCode(s, list, user, { perDay = limits.perDay, eager = false } = {}) {
  const code = String(randomInt(1000000)).padStart(6, '0')
  const secret = await hash(code)
  return s.transaction(async (session) => {
    const now = Date.now()
    const old = await s[list].findById(user).session(session).lean()
    const sent = (old?.sent ?? []).filter((at) => now - at < day)
    const since = now - (sent.at(-1) ?? 0)
    if (since < limits.wait - 5000 && (!eager || isOpen(old)))
      return { wait: Math.ceil((limits.wait - since) / 1000) }
    if (sent.length >= perDay) return { wait: 0, problem: 'limit' }
    const until = new Date(now + limits.lasts)
    await s[list].replaceOne(
      { _id: user },
      { hash: secret, tries: 0, until, sent: [...sent, new Date(now)], expires: new Date(now + day) },
      { upsert: true, session }
    )
    return { code, wait: limits.wait / 1000 }
  })
}
/** An email that never left does not count, and its code opens nothing. */
const forgetCode = (s, list, user) =>
  s[list].updateOne({ _id: user }, { $set: { until: new Date(0) }, $pop: { sent: 1 } })

/**
 * Compares a guess, and gives back how to use the code up inside a transaction. Every guess is counted before it is
 * compared, so many at once do not get more of them.
 */
async function guess(s, list, user, code) {
  const open = () => ({ _id: user, until: { $gt: new Date() } })
  const found =
    user &&
    (await s[list]
      .findOneAndUpdate({ ...open(), tries: { $lt: limits.tries } }, { $inc: { tries: 1 } })
      .lean())
  const right = await matches(found?.hash, code)
  check(right, wrong, 422, 'CODE')
  return async (session) => {
    const used = await s[list].updateOne(
      { ...open(), hash: found.hash },
      { $set: { until: new Date(0) } },
      { session }
    )
    check(used.modifiedCount, wrong, 422, 'CODE')
  }
}

/** Sends a code, if there is someone to send it to. Whoever asked gets the same answer either way. */
async function sendCode(s, { by, send }, email) {
  const u = await find(s, email)
  // Whoever made the account may have mistyped the address. Until its owner has confirmed it, a code could reach a stranger.
  const to = u && (by === 'mobile' ? mobile(u.phone) : u.verified && u.email)
  if (!to) return
  const { code } = await makeCode(s, 'codes', u._id)
  if (code) await send(to, code)
}

/** Takes the right code once. It gives back what `/auth/recovery/complete` needs. */
async function checkCode(s, { email, code }) {
  const u = await find(s, email)
  const use = await guess(s, 'codes', u?._id, code)
  return s.transaction(async (session) => {
    await use(session)
    return { token: await issue(s, session, u._id, 'recover') }
  })
}
module.exports = { checkCode, forgetCode, guess, limits, makeCode, sendCode, wrong }
