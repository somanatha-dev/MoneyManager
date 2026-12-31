// Deleting one's own account. It is the same as when the super admin does it: closed at once, kept for 30 days so that it
// can be brought back, and then erased by db/cleaner.js.
const { isAdmin, isSuper } = require('../../../Frontend/src/domain/people.js')
const { check, conflict } = require('../middlewares/access')
const { active, audit, endAccess, lockAdmins, verify } = require('./identity')
const { erasedOn } = require('./people')
const { guess } = require('./recovery')
const { sendTo } = require('./signin')

/** For the log. A message from the database can hold its address. */
const notSent = ({ name, message }) =>
  console.error('Goodbye not sent.', name.startsWith('Mongo') ? name : message)

/**
 * Closes the account of whoever asks. Those who need a code to sign in need one for this too. The first time without a
 * `code` sends one, and the answer has the `step` that is missing.
 */
async function leave(s, config, req, { password, code }) {
  const { me } = req
  check(
    !isSuper(me),
    'MoneyManager always needs a super admin. Make somebody else the super admin first.',
    403,
    'SUPER_ADMIN'
  )
  await verify(s, me, password)
  const needsCode = !!config.needsCode?.(me)
  if (needsCode && !code) return { step: 'code', ...(await sendTo(s, config, req, me, config.leavingCode)) }
  const use = needsCode && (await guess(s, 'signincodes', me._id, code))
  const removed = new Date()
  await s.transaction(async (session) => {
    if (isAdmin(me)) await lockAdmins(s, session)
    if (use) await use(session)
    // Their role may have changed a moment ago, and the one super admin may never go.
    const done = await s.users.updateOne(
      { _id: me._id, epoch: me.epoch, ...active, role: { $ne: 'Super admin' } },
      { $set: { removed }, $inc: { epoch: 1, revision: 1 } },
      { session }
    )
    if (!done.matchedCount) conflict()
    await endAccess(s, session, me._id)
    await audit(s, session, me._id, me._id, 'left')
  })
  const day = erasedOn(removed)
  // It is done, with or without this email. An address that nobody has confirmed may belong to a stranger.
  if (me.verified) config.goodbye?.(me.email, day).catch(notSent)
  return { erasedOn: day }
}
module.exports = { leave }
