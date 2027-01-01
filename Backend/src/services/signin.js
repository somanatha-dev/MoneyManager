// A code by email when somebody signs in on a device that has not proven itself yet. A stolen password alone then opens
// nothing. LOGIN_CODES says for whom, see DEPLOY.md, Codes at sign-in.
const { randomInt } = require('node:crypto')
const { hiddenEmail, isSuper } = require('../../../Frontend/src/domain/people.js')
const { check, digest } = require('../middlewares/access')
const { browserOf } = require('./devices')
const { active, issue } = require('./identity')
const { forgetCode, guess, makeCode, wrong } = require('./recovery')

/** More than for a forgotten password. Somebody without a computer of their own needs one for each sign-in. */
const perDay = 10
// Version 2 had admins as well, and a server may still say "admins".
const groups = { off: null, super: isSuper, admins: isSuper, everyone: () => true }

/**
 * Who needs a code. Whatever is wrong with the setting means "off", and `warning` says why. Otherwise a slip of the finger
 * would keep everybody out.
 */
function readLoginCodes(env, { signInCode } = {}) {
  const chosen = env.LOGIN_CODES?.trim().toLowerCase() || 'off'
  if (!Object.hasOwn(groups, chosen))
    return { warning: 'LOGIN_CODES can only be "off", "super", "admins" or "everyone". It is off now.' }
  if (groups[chosen] && !signInCode)
    return { warning: 'LOGIN_CODES needs a way to send emails. It is off now.' }
  return { needsCode: groups[chosen] ?? undefined, chosen, warning: '' }
}

/**
 * Sends a code, and says how that went. The code before it still works if it is too soon for another. `send` has the words
 * of the email.
 */
async function sendTo(s, config, req, u, send = config.signInCode) {
  const { code, wait, problem } = await makeCode(s, 'signincodes', u._id, { perDay, eager: true })
  const about = { to: hiddenEmail(u.email), wait, ...(problem ? { problem } : {}) }
  if (!code) return about
  const where = req.native ? 'a phone' : browserOf(req.get('user-agent')) || 'a browser'
  try {
    await send(u.email, code, where)
    return about
  } catch ({ name, message }) {
    // A message from the database can hold its address.
    console.error('Code not sent.', name.startsWith('Mongo') ? name : message)
    await forgetCode(s, 'signincodes', u._id)
    return { ...about, wait: 0, problem: 'mail' }
  }
}
const hasSpare = async (s, user) => !!(await s.recoverycodes.exists({ user }))

/** The password was right. The ticket remembers that for ten minutes, until the code is here as well. */
async function begin(s, config, req, u) {
  const ticket = await s.transaction((session) => issue(s, session, u._id, 'signin'))
  // Also when no email can be sent. A code on paper opens the account then.
  const [sent, spare] = await Promise.all([sendTo(s, config, req, u), hasSpare(s, u._id)])
  return { step: 'code', ticket, ...sent, spare }
}

const tooLate = 'That took too long. Sign in again.'
/** Whose ticket this is. It ends with their access, a new password or another address. */
async function holderOf(s, raw) {
  const ticket = { _id: digest(raw), purpose: 'signin', expires: { $gt: new Date() } }
  const found = await s.tokens.findOne(ticket).lean()
  const u = found && (await s.users.findOne({ _id: found.user, ...active }).lean())
  check(u, tooLate, 422, 'TICKET')
  return { u, ticket }
}
async function again(s, config, req, raw) {
  const { u } = await holderOf(s, raw)
  return sendTo(s, config, req, u)
}

/** Only letters and digits that nobody mixes up when they read them from paper. */
const letters = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
const plain = (typed) => typed.toUpperCase().replace(/[\s-]/g, '')
const makeSpare = () => Array.from({ length: 16 }, () => letters[randomInt(letters.length)]).join('')

/** Ten new codes for paper. The ones from before stop working. Only their hashes are kept, so this shows them once. */
async function makeRecoveryCodes(s, user) {
  const codes = Array.from({ length: 10 }, makeSpare)
  await s.transaction(async (session) => {
    await s.recoverycodes.deleteMany({ user }, { session })
    const made = new Date()
    await s.recoverycodes.insertMany(
      codes.map((code) => ({ _id: digest(code), user, made })),
      { session }
    )
  })
  return codes.map((code) => code.replace(/(.{4})(?=.)/g, '$1-'))
}
const recoveryCodesLeft = (s, user) => s.recoverycodes.countDocuments({ user })

/** Takes the ticket and the right code, both once. Gives back whoever is in now. */
async function finish(s, { ticket: raw, code }) {
  const { u, ticket } = await holderOf(s, raw)
  const typed = plain(code)
  const byEmail = /^\d{6}$/.test(typed)
  const use = byEmail
    ? await guess(s, 'signincodes', u._id, typed)
    : async (session) => {
        const { deletedCount } = await s.recoverycodes.deleteOne(
          { _id: digest(typed), user: u._id },
          { session }
        )
        check(deletedCount, wrong, 422, 'CODE')
      }
  return s.transaction(async (session) => {
    const { deletedCount } = await s.tokens.deleteOne(ticket, { session })
    check(deletedCount, tooLate, 422, 'TICKET')
    await use(session)
    if (!byEmail || u.verified) return u
    // Whoever can read that inbox has shown that the address is theirs.
    const news = { $set: { verified: true }, $inc: { revision: 1 } }
    return s.users
      .findOneAndUpdate({ _id: u._id, ...active }, news, { returnDocument: 'after', session })
      .lean()
  })
}

module.exports = { again, begin, finish, makeRecoveryCodes, readLoginCodes, recoveryCodesLeft, sendTo }
