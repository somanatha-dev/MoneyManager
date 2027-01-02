// Who someone is: their own account, their password, and the one super admin.
const argon = require('argon2')
const { z } = require('zod')
const { Types } = require('mongoose')
const { clock } = require('../../../Frontend/src/domain/model.js')
const { quietDays } = require('../../../Frontend/src/domain/moving.js')
const { isSuper, mobile, tints } = require('../../../Frontend/src/domain/people.js')
const { digest, token, check } = require('../middlewares/access')
const { text } = require('./validation')
const email = z.string().trim().max(120).email().toLowerCase()
const name = text().trim().min(1).max(60)
const password = z.string().min(8).max(128)
/** Empty, or an Indian mobile number. It is kept as ten digits. */
const phone = z
  .string()
  .trim()
  .max(20)
  .refine((text) => !text || mobile(text))
  .transform(mobile)
const hash = (value) =>
  argon.hash(value, { type: argon.argon2id, memoryCost: 19456, timeCost: 3, parallelism: 1 })
/** For an address without an account, so that the answer takes as long as for one with. */
let nobody
const matches = async (stored, value) =>
  argon.verify(stored || (await (nobody ??= hash(token()))), value).then((ok) => ok && !!stored)

/** The moment when a new address counts, for an account that nobody has used since. With -1 it is the other way round. */
const movesOn = (since, way = 1) => Number(since) + way * quietDays * 86400000
/** A new address that waits for the owner of the account, as both of them see it. See services/moving.js. */
const movingOf = ({ moving }) =>
  moving && { moving: { email: moving.email, from: clock(movesOn(moving.since)).slice(0, 16) } }
const profile = (u) => ({
  id: String(u._id),
  name: u.name,
  phone: u.phone || '',
  email: u.email,
  role: u.role,
  revision: u.revision,
  verified: u.verified,
  temporary: !!u.temporary,
  ...movingOf(u),
})
/** Accounts that are there. A deleted one is only kept so that it can be brought back. */
const active = { on: true, removed: { $exists: false } }
/** Those that can be used right now as well. */
const usable = { ...active, stopped: { $exists: false } }
/** `target` is missing for something that was about everybody. `detail` says what exactly. */
const audit = (s, session, actor, target, action, detail) =>
  s.audit.create(
    [{ actor, action, at: new Date(), ...(target ? { target } : {}), ...(detail ? { detail } : {}) }],
    { session }
  )
/** Stops codes that are on their way. How many were sent today still counts. */
async function cancelCode(s, user, session) {
  for (const list of ['codes', 'signincodes'])
    await s[list].updateOne({ _id: user }, { $set: { until: new Date(0) } }, { session })
}
/** Signs a person out everywhere, except from the session in `but`. Links and codes that are on their way stop working too. */
async function endAccess(s, session, user, but) {
  const others = (id) => ({ user, ...(id ? { _id: { $ne: id } } : {}) })
  await s.sessions.deleteMany(others(but?._id), { session })
  await s.devices.deleteMany(others(but?.device), { session })
  await s.tokens.deleteMany({ user }, { session })
  await cancelCode(s, user, session)
}
/** Changes of the super admin wait for each other, so that two of them cannot overlap. */
const oneAtATime = (s, session) =>
  s.locks.updateOne({ _id: 'super' }, { $inc: { rev: 1 } }, { upsert: true, session })

const minutes = { recover: 10, verify: 20, signin: 10, stopped: 30 }
async function issue(s, session, user, purpose, email) {
  const raw = token()
  const expires = new Date(Date.now() + minutes[purpose] * 60000)
  await s.tokens.deleteMany({ user, purpose }, { session })
  await s.tokens.create([{ _id: digest(raw), purpose, user, email, expires }], { session })
  return raw
}
async function verify(s, me, value) {
  const { password } = await s.users.findById(me._id).select('+password').lean()
  check(
    typeof value === 'string' && value.length <= 128 && (await matches(password, value)),
    'Check your current password.',
    403,
    'REAUTH'
  )
}
/** Uses up what `issue` gave out: a new password after the right code, or an address that was confirmed. */
async function consume(s, purpose, { token: raw, password: chosen }) {
  const recover = purpose === 'recover'
  const query = { _id: digest(raw), purpose, expires: { $gt: new Date() } }
  const invalid = recover
    ? 'That took too long. Ask for a new code.'
    : 'This link has expired or was already used.'
  check(await s.tokens.exists(query), invalid)
  const secret = recover && (await hash(chosen))
  return s.transaction(async (session) => {
    const ticket = await s.tokens
      .findOneAndDelete({ ...query, expires: { $gt: new Date() } }, { session })
      .lean()
    check(ticket, invalid)
    const { user } = ticket
    const u = await s.users.findOne({ _id: user, ...active }, { email: 1, stopped: 1 }, { session }).lean()
    check(u, invalid)
    // Whoever holds the inbox and has chosen a new password is the owner. Nobody else can use the account any more.
    const unlocks = recover && u.stopped?.kind === 'locked'
    const patch = recover
      ? { password: secret, invited: false, temporary: false }
      : { verified: true, email: ticket.email }
    // Whoever confirms the address they sign in with already changes nothing that a device has to prove again.
    const isSame = !recover && u.email === ticket.email
    await s.users.updateOne(
      { _id: user },
      // They hold the inbox that is there now, or have chosen one. Another address that waits is not theirs.
      {
        $set: patch,
        $unset: { moving: 1, ...(unlocks ? { stopped: 1 } : {}) },
        $inc: { revision: 1, ...(isSame ? {} : { epoch: 1 }) },
      },
      { session }
    )
    if (!isSame) await endAccess(s, session, user)
    await audit(s, session, user, user, purpose)
    if (unlocks) await audit(s, session, user, user, 'unlock-own')
    return user
  })
}

/** Everything a new account needs. `password` is a hash. */
const newAccount = (details) => {
  const _id = new Types.ObjectId()
  return {
    phone: '',
    on: true,
    invited: true,
    temporary: true,
    verified: false,
    epoch: 0,
    revision: 1,
    prefs: {},
    tint: tints[_id.id.at(-1) % tints.length],
    ...details,
    _id,
  }
}
const withMoney =
  'That account has money in it. The super admin needs one of their own, with another email address.'
const hasMoney = (s, owner, session) => s.ledgers.exists({ owner, state: 'active' }).session(session ?? null)
/**
 * Makes the one super admin. Only the command on the server's own computer does this, see src/db/superadmin.js. An
 * account with this address is used if there is no money in it. Whoever was super admin before keeps their entries, in an
 * ordinary account.
 */
async function makeSuperAdmin(s, details) {
  const input = z.strictObject({ email, name, phone, password }).parse(details)
  const chosen = { ...input, password: await hash(input.password), role: 'Super admin' }
  Object.assign(chosen, { on: true, invited: false, temporary: false })
  return s.transaction(async (session) => {
    await oneAtATime(s, session)
    const u = await s.users.findOne({ email: input.email }).session(session)
    // From before version 3 a super admin may still have some. They must be able to get a new password too.
    check(!u || isSuper(u) || !(await hasMoney(s, u._id, session)), withMoney, 409, 'HAS_MONEY')
    const before = await s.users.findOne({ role: 'Super admin' }).session(session)
    const id = u?._id ?? new Types.ObjectId()
    if (before && !before._id.equals(id)) {
      before.role = 'Member'
      before.revision++
      await before.save({ session })
      await s.recoverycodes.deleteMany({ user: before._id }, { session })
    }
    if (u) {
      u.set({
        ...chosen,
        removed: undefined,
        moving: undefined,
        epoch: u.epoch + 1,
        revision: u.revision + 1,
      })
      await u.save({ session })
      await endAccess(s, session, id)
    } else await s.users.create([{ ...newAccount(chosen), _id: id }], { session })
    await audit(s, session, id, before?._id ?? id, 'super')
    return { id: String(id), isNew: !u }
  })
}
/**
 * Gives the money of a super admin from before version 3 an account of its own. The account with the entries stays what
 * it is, with its devices and chats, and gets the new address and password. The super admin gets a new, empty account
 * with the address and password from before. So not a single entry moves, and both are ready at once.
 */
async function giveMoneyAnAccount(s, me, input) {
  const secret = await hash(input.password)
  return s.transaction(async (session) => {
    await oneAtATime(s, session)
    const u = await s.users
      .findOne({ _id: me._id, epoch: me.epoch, ...active })
      .select('+password')
      .session(session)
    check(u && isSuper(u) && (await hasMoney(s, u._id, session)), 'This is done already.', 409, 'DONE')
    check(input.email !== u.email, 'The account for your money needs another email address.', 422, 'SAME')
    const isSame = await matches(u.password, input.password)
    check(!isSame, 'Choose another password than the one of the super admin.', 422, 'SAME')
    const isTaken = await s.users.exists({ email: input.email }).session(session)
    check(!isTaken, 'Another account already uses that email.', 409, 'EMAIL_TAKEN')
    const { name, phone, email, password, verified } = u
    const details = { name, phone, email, password, verified, invited: false, temporary: false }
    const boss = newAccount({ ...details, role: 'Super admin' })
    u.set({ name: input.name, email: input.email, password: secret, role: 'Member', verified: false })
    u.set({ moving: undefined, revision: u.revision + 1 })
    await u.save({ session })
    await s.users.create([boss], { session })
    // The paper with these codes belongs to the super admin. A link or code on its way was for the address from before.
    await s.recoverycodes.updateMany({ user: u._id }, { $set: { user: boss._id } }, { session })
    await s.tokens.deleteMany({ user: u._id }, { session })
    await cancelCode(s, u._id, session)
    // What the super admin did with the accounts of others is part of that account, and not of anybody's money.
    const done = { actor: u._id, target: { $ne: u._id } }
    await s.audit.updateMany(done, { $set: { actor: boss._id } }, { session })
    await audit(s, session, boss._id, u._id, 'apart')
    return s.users.findById(boss._id).session(session).lean()
  })
}
/** Version 2 had admins as well. Everybody has an ordinary account now, and nothing tells of them any more. */
async function forgetAdmins(s) {
  await s.users.updateMany({ role: 'Admin' }, { $set: { role: 'Member' }, $inc: { revision: 1 } })
  await s.audit.deleteMany({ action: { $in: ['promote', 'demote'] } })
}
module.exports = {
  active,
  usable,
  audit,
  cancelCode,
  consume,
  email,
  endAccess,
  forgetAdmins,
  giveMoneyAnAccount,
  hash,
  hasMoney,
  issue,
  makeSuperAdmin,
  matches,
  movesOn,
  movingOf,
  name,
  newAccount,
  oneAtATime,
  password,
  phone,
  profile,
  verify,
  withMoney,
}
