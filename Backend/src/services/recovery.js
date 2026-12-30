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

const find = (s, email) => s.users.findOne({ email, ...active }).lean()

/** Sends a code, if there is someone to send it to. Whoever asked gets the same answer either way. */
async function sendCode(s, { by, send }, email) {
  const u = await find(s, email)
  // Whoever made the account may have mistyped the address. Until its owner has confirmed it, a code could reach a stranger.
  const to = u && (by === 'mobile' ? mobile(u.phone) : u.verified && u.email)
  if (!to) return
  const code = String(randomInt(1000000)).padStart(6, '0')
  const secret = await hash(code)
  // Counted before it is sent, so that two requests at once do not send two.
  const allowed = await s.transaction(async (session) => {
    const now = Date.now()
    const old = await s.codes.findById(u._id).session(session).lean()
    const sent = (old?.sent ?? []).filter((at) => now - at < day)
    if (sent.length >= limits.perDay || now - (sent.at(-1) ?? 0) < limits.wait - 5000) return false
    const until = new Date(now + limits.lasts)
    await s.codes.replaceOne(
      { _id: u._id },
      { hash: secret, tries: 0, until, sent: [...sent, new Date(now)], expires: new Date(now + day) },
      { upsert: true, session }
    )
    return true
  })
  if (allowed) await send(to, code)
}

/** Takes the right code once. It gives back what `/auth/recovery/complete` needs. */
async function checkCode(s, { email, code }) {
  const u = await find(s, email)
  const open = () => ({ _id: u._id, until: { $gt: new Date() } })
  // Every guess is counted before it is compared, so many at once do not get more of them.
  const found =
    u &&
    (await s.codes
      .findOneAndUpdate({ ...open(), tries: { $lt: limits.tries } }, { $inc: { tries: 1 } })
      .lean())
  const right = await matches(found?.hash, code)
  const wrong = 'That code is wrong or too old. Check it, or ask for a new one.'
  check(right, wrong, 422, 'CODE')
  return s.transaction(async (session) => {
    const used = await s.codes.updateOne(
      { ...open(), hash: found.hash },
      { $set: { until: new Date(0) } },
      { session }
    )
    check(used.modifiedCount, wrong, 422, 'CODE')
    return { token: await issue(s, session, u._id, 'recover') }
  })
}
module.exports = { checkCode, limits, sendCode }
