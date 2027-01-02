// A new email address for an account that somebody uses. Whoever reads that inbox can choose a new password, so the
// super admin may not simply put another address into the account: its owner says yes on a device that is signed in, or
// nobody uses the account for a few days. That also holds for phones with version 1, which show no question.
const { quietDays } = require('../../../Frontend/src/domain/moving.js')
const { check } = require('../middlewares/access')
const { active, audit, cancelCode, movesOn, usable } = require('./identity')

const taken = 'Another account already uses that email.'
/** Whether somebody else signs in with this address. */
const isTaken = (s, session, { _id }, email) => s.users.exists({ email, _id: { $ne: _id } }).session(session)

/** Whoever reads the new inbox has not proven anything yet, and codes on their way to the old one open nothing more. */
async function forgetInbox(s, session, user) {
  await s.tokens.deleteMany({ user }, { session })
  await s.devices.updateMany({ user }, { $unset: { trustedUntil: 1 } }, { session })
  await cancelCode(s, user, session)
}

/** Writes down what was asked for. `me` is the super admin. */
async function ask(s, session, u, email, me) {
  check(!(await isTaken(s, session, u, email)), taken, 409, 'EMAIL_TAKEN')
  u.moving = { email, since: new Date(), by: me._id }
}
/** After somebody was kept out of their account for a while, they get all of the days to answer. */
function startAgain(u) {
  if (u.moving) u.moving.since = new Date()
}

/** From now on this is the address. Its owner agreed, or had the time to say no, so codes may go there. */
async function move(s, session, u) {
  const { email } = u.moving
  if (await isTaken(s, session, u, email)) return false
  u.set({ email, verified: true, moving: undefined })
  await forgetInbox(s, session, u._id)
  return true
}

/** The owner says yes or no. `email` is the address they were shown, so nobody agrees to another one by accident. */
const answer = (s, { me: { _id, epoch } }, { email, agree }) =>
  s.transaction(async (session) => {
    const u = await s.users.findOne({ _id, epoch, ...active }).session(session)
    check(u?.moving?.email === email, 'This question is not open any more.', 409, 'ANSWERED')
    if (agree) check(await move(s, session, u), taken, 409, 'EMAIL_TAKEN')
    else u.moving = undefined
    u.revision++
    await u.save({ session })
    await audit(s, session, _id, _id, agree ? 'address-yes' : 'address-no')
    return u
  })

/** Takes over the addresses of accounts that nobody has used since. The clean-up of the server does this. */
async function moveAll(s, now = Date.now()) {
  // Whoever is suspended cannot say no, so nothing moves before they are back.
  const due = { ...usable, 'moving.since': { $lt: new Date(movesOn(now, -1)) } }
  for (const { _id } of await s.users.find(due, { _id: 1 }).lean())
    await s.transaction(async (session) => {
      // Somebody may have signed in a moment ago.
      const u = await s.users.findOne({ _id, ...due }).session(session)
      if (!u) return
      const { by } = u.moving
      const done = await move(s, session, u)
      if (!done) u.moving = undefined
      u.revision++
      await u.save({ session })
      await audit(s, session, by, _id, done ? 'email' : 'address-back')
    })
}
module.exports = { answer, ask, forgetInbox, moveAll, quietDays, startAgain }
