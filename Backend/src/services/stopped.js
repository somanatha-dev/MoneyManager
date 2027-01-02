// A suspended account. Nobody is signed in to it, and still its owner can do three things: save their records, write once
// to the super admin, and delete the account. What the two kinds mean is in Frontend/src/domain/stopped.js.
const { z } = require('zod')
const { isSuper } = require('../../../Frontend/src/domain/people.js')
const {
  lockedText,
  longestReview,
  stoppedNow,
  suspendedText,
} = require('../../../Frontend/src/domain/stopped.js')
const { check, digest, fail } = require('../middlewares/access')
const { read } = require('../db/ledger')
const { active, audit, issue } = require('./identity')
const { text } = require('./validation')

const ticket = z.string().length(43)
const bodies = {
  backup: z.strictObject({ ticket }),
  review: z.strictObject({ ticket, text: text().trim().min(1).max(longestReview) }),
  leave: z.strictObject({ ticket, password: z.string().min(1).max(128) }),
}

/**
 * Lets everybody through whose account is open. Otherwise it says why not. It is asked after the password was right, and
 * after the code if somebody needs one. `part` is "locked" before that code, because a thief may have that inbox as well.
 */
async function pass(s, config, req, u, part) {
  const now = stoppedNow(u.stopped, req.today)
  if (!now || isSuper(u)) return
  if (now.kind === 'locked') {
    const canGetCode = config.codes && (config.codes.by === 'mobile' ? !!u.phone : u.verified)
    return fail(403, 'LOCKED', lockedText(!!canGetCode))
  }
  if (part === 'locked') return
  const raw = await s.transaction((session) => issue(s, session, u._id, 'stopped'))
  const { until, words, review } = now
  fail(403, 'SUSPENDED', suspendedText(now), {
    stopped: {
      ticket: raw,
      name: u.name,
      ...(until ? { until } : {}),
      ...(words ? { words } : {}),
      /** What they wrote already. */
      ...(review ? { review: review.text } : {}),
      entries: !!(await s.ledgers.exists({ owner: u._id, state: 'active' })),
    },
  })
}

/** Whose ticket this is. It is worth nothing once the account is open again, or deleted. */
async function holderOf(s, req, raw) {
  const found = await s.tokens
    .findOne({ _id: digest(raw), purpose: 'stopped', expires: { $gt: new Date() } })
    .lean()
  const u = found && (await s.users.findOne({ _id: found.user, ...active }).lean())
  const isStill = u && stoppedNow(u.stopped, req.today)?.kind === 'suspended'
  check(isStill, 'That took too long. Sign in again.', 422, 'TICKET')
  return u
}

async function backup(s, req) {
  const u = await holderOf(s, req, bodies.backup.parse(req.body).ticket)
  const found = await read(s, u._id, req.today)
  check(found?.ledger, 'There are no records in this account.', 404, 'NO_LEDGER')
  return { app: 'MoneyManager', saved: req.today, ledger: found.ledger }
}
async function review(s, req) {
  const { ticket, text } = bodies.review.parse(req.body)
  const u = await holderOf(s, req, ticket)
  await s.transaction(async (session) => {
    const { matchedCount } = await s.users.updateOne(
      { _id: u._id, 'stopped.kind': 'suspended', 'stopped.review': { $exists: false } },
      { $set: { 'stopped.review': { text, at: new Date() } }, $inc: { revision: 1 } },
      { session }
    )
    check(matchedCount, 'You have written already. Wait for the answer.', 409, 'ASKED')
    await audit(s, session, u._id, u._id, 'review')
  })
}

module.exports = { backup, bodies, holderOf, pass, review }
