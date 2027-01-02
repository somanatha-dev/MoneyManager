const { clock } = require('../../../Frontend/src/domain/model.js')
const { keptFor } = require('../../../Frontend/src/domain/people.js')
const { forgetAdmins } = require('../services/identity')
const { moveAll } = require('../services/moving')
const { lists } = require('./shape')

/** Every collection whose documents belong to a ledger. */
const contents = [
  ...Object.values(lists).map((list) => list.name),
  ...['reviews', 'removals', 'conversations', 'turns', 'proposals', 'dismissals'],
]

/** Deletes everything in a ledger, but not the ledger itself. */
async function empty(s, ledger) {
  for (const name of contents) await s[name].deleteMany({ ledger })
}

/** Deletes ledgers that were replaced, or staged and never confirmed, once their time is up. */
async function clean(s) {
  for (;;) {
    // Taking it first means nobody can bring it back halfway. If this stops, the next run carries on.
    const ledger = await s.ledgers
      .findOneAndUpdate(
        { expires: { $lt: new Date() }, state: { $ne: 'active' } },
        { $set: { state: 'deleting' } },
        { projection: { _id: 1 } }
      )
      .lean()
    if (!ledger) return
    await empty(s, ledger._id)
    await s.ledgers.deleteOne({ _id: ledger._id })
  }
}

const lastDay = () => Date.now() - keptFor * 86400000
/** Whether a deleted account can no longer be brought back. */
const gone = (u) => u.removed && u.removed.getTime() < lastDay()

/**
 * Deletes everything a person has. Their account goes last, so that this carries on the next time if it stops halfway.
 * An account that was not deleted before is left alone.
 */
async function eraseAccount(s, id) {
  const u = await s.users.findById(id).lean()
  if (!u || !gone(u)) return
  await s.ledgers.updateMany({ owner: id }, { $set: { state: 'deleting', expires: new Date(0) } })
  await clean(s)
  for (const name of ['sessions', 'devices', 'tokens', 'reports', 'recoverycodes', 'usage'])
    await s[name].deleteMany({ user: id })
  await s.rules.deleteOne({ _id: String(id) })
  await s.operations.deleteMany({ owner: id })
  await s.codes.deleteOne({ _id: id })
  await s.signincodes.deleteOne({ _id: id })
  await s.exports.deleteOne({ _id: id })
  await s.users.deleteOne({ _id: id })
}
async function eraseAccounts(s) {
  const people = await s.users.find({ removed: { $lt: new Date(lastDay()) } }, { _id: 1 }).lean()
  for (const { _id } of people) await eraseAccount(s, _id)
}

/** Ends suspensions whose day has come. Nobody waits for this, because signing in looks at the day itself. */
async function liftAll(s, today = clock().slice(0, 10)) {
  const revision = { $inc: { revision: 1 } }
  const over = { 'stopped.until': { $exists: true, $lte: today } }
  await s.users.updateMany(over, { $unset: { stopped: 1 }, ...revision })
  // Accounts that were switched off before there were suspended ones. They now say the same in another way.
  const stopped = { kind: 'suspended', since: new Date() }
  await s.users.updateMany({ on: false }, { $set: { on: true, stopped }, ...revision })
}

/** Cleans now and every ten minutes. */
function keepClean(s) {
  const run = () =>
    clean(s)
      .then(() => eraseAccounts(s))
      .then(() => liftAll(s))
      .then(() => moveAll(s))
      .then(() => forgetAdmins(s))
      .catch((error) => console.error('Cleaning failed', error.name, error.code || ''))
  const timer = setInterval(run, 600000)
  timer.unref()
  run()
  return () => clearInterval(timer)
}

module.exports = { clean, contents, empty, eraseAccount, eraseAccounts, gone, keepClean, liftAll }
