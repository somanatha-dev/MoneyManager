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
/** Accounts that can sign in. A deleted one is only kept so that it can be brought back. */
const active = { on: true, removed: { $exists: false } }
const audit = (s, session, actor, target, action) =>
  s.audit.create([{ actor, target, action, at: new Date() }], { session })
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
const lockAdmins = (s, session) =>
  s.locks.updateOne({ _id: 'admins' }, { $inc: { rev: 1 } }, { upsert: true, session })

const minutes = { recover: 10, verify: 20, signin: 10 }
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
    const u = await s.users.findOne({ _id: user, ...active }, { email: 1 }, { session }).lean()
    check(u, invalid)
    const patch = recover
      ? { password: secret, invited: false, temporary: false }
      : { verified: true, email: ticket.email }
    // Whoever confirms the address they sign in with already changes nothing that a device has to prove again.
    const isSame = !recover && u.email === ticket.email
    await s.users.updateOne(
      { _id: user },
      // They hold the inbox that is there now, or have chosen one. Another address that waits is not theirs.
      { $set: patch, $unset: { moving: 1 }, $inc: { revision: 1, ...(isSame ? {} : { epoch: 1 }) } },
      { session }
    )
    if (!isSame) await endAccess(s, session, user)
    await audit(s, session, user, user, purpose)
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
    await lockAdmins(s, session)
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
 * Version 2 had admins as well. They become ordinary accounts, with everything that is in them. While a new version
 * starts, the old one is still there and could make another, so the clean-up of the server looks for them every time.
 */
async function endAdmins(s) {
  const found = await s.users.find({ role: 'Admin' }, { _id: 1 }).lean()
  if (!found.length) return
  const boss = await s.users.findOne({ role: 'Super admin' }, { _id: 1 }).lean()
  for (const { _id } of found)
    await s.transaction(async (session) => {
      const change = { $set: { role: 'Member' }, $inc: { revision: 1 } }
      const { modifiedCount } = await s.users.updateOne({ _id, role: 'Admin' }, change, { session })
      if (modifiedCount) await audit(s, session, boss?._id ?? _id, _id, 'demote')
    })
}
module.exports = {
  active,
  audit,
  cancelCode,
  consume,
  email,
  endAccess,
  endAdmins,
  hash,
  hasMoney,
  issue,
  lockAdmins,
  makeSuperAdmin,
  matches,
  movesOn,
  movingOf,
  name,
  newAccount,
  password,
  phone,
  profile,
  verify,
  withMoney,
}
