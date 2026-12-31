// The accounts of other people. Who may do what is written down in Frontend/src/domain/people.js.
const { randomInt } = require('node:crypto')
const { z } = require('zod')
const { Types } = require('mongoose')
const { clock } = require('../../../Frontend/src/domain/model.js')
const { can, isSuper, keptFor, leads, rolesFor } = require('../../../Frontend/src/domain/people.js')
const { check, conflict, revision } = require('../middlewares/access')
const { eraseAccount, gone } = require('../db/cleaner')
const {
  active,
  audit,
  cancelCode,
  email,
  endAccess,
  hash,
  lockAdmins,
  name,
  newAccount,
  password,
  phone,
} = require('./identity')

const role = z.enum(['Admin', 'Member'])
/** What each request may say. Without a password, one is made up and given back once. */
const bodies = {
  create: z.strictObject({ name, email, phone: phone.default(''), role: role.default('Member') }).extend({
    password: password.optional(),
  }),
  edit: z.strictObject({ name, email, phone }).partial(),
  role: z.strictObject({ role }),
  access: z.strictObject({ on: z.boolean() }),
  password: z.strictObject({ password }).partial(),
}
/** The day a deleted account is erased for good. */
const erasedOn = (removed) => clock(removed.getTime() + keptFor * 86400000).slice(0, 10)
const person = (u) => ({
  id: String(u._id),
  name: u.name,
  email: u.email,
  phone: u.phone || '',
  on: u.on,
  invited: u.invited,
  temporary: !!u.temporary,
  // Codes only go to an address that its owner has confirmed.
  verified: u.verified,
  role: u.role,
  tint: u.tint,
  revision: u.revision,
  ...(u.removed ? { erasedOn: erasedOn(u.removed) } : {}),
})
const only = 'Only the super admin can do this.'
const unknown = 'No such account.'
const taken = 'Another account already uses that email.'

const words =
  'amber apple banyan beach bridge candle cedar cloud coral cricket dune eagle ember falcon fern field forest garden ginger harbour hazel honey island jasmine kite lagoon lantern lemon lotus mango maple meadow monsoon moon mountain neem ocean olive orchid papaya peacock pebble pepper pine planet quartz rain river saffron silver sparrow spice spring stone storm summer sunrise tamarind teak temple tiger tulip valley violet water willow winter'.split(
    ' '
  )
/** Easy to read out on the phone. It only has to last until the person chooses their own. */
const makePassword = () =>
  [words, words].map((list) => list[randomInt(list.length)]).join('-') + '-' + randomInt(1000, 10000)

/** The account in the address. Anything that cannot be one gets the same answer as an unknown one. */
function personId(req) {
  check(/^[0-9a-f]{24}$/.test(req.params.id), unknown, 404, 'NOT_FOUND')
  return new Types.ObjectId(req.params.id)
}
/** Whether this admin may know about the account at all. */
const reaches = (me, u) => u && leads(me, u) && (!u.removed || (isSuper(me) && !gone(u)))

/** Whoever still has a phone with version 1. Since there is a newer one, it matters: that one cannot enter codes. */
const withOldApp = async (s, release) =>
  release?.latest
    ? s.sessions.distinct('user', {
        channel: 'native',
        app: { $exists: false },
        expires: { $gt: new Date() },
      })
    : []
async function list(s, me, release) {
  const [people, old] = await Promise.all([
    s.users.find({ _id: { $ne: me._id } }).lean(),
    withOldApp(s, release),
  ])
  const hasOld = new Set(old.map(String))
  return people
    .filter((u) => reaches(me, u))
    .map((u) => ({ ...person(u), ...(hasOld.has(String(u._id)) ? { oldApp: true } : {}) }))
}
async function read(s, me, req) {
  const u = await s.users.findById(personId(req)).lean()
  check(reaches(me, u), unknown, 404, 'NOT_FOUND')
  return person(u)
}
/** What admins did, newest first. Of what people do with their own account, only that they deleted it is here. */
async function history(s, me, req) {
  const target = req.params.id && new Types.ObjectId((await read(s, me, req)).id)
  const events = await s.audit
    .find({
      ...(target ? { target } : {}),
      $or: [{ $expr: { $ne: ['$actor', '$target'] } }, { action: 'left' }],
    })
    .sort({ at: -1 })
    .limit(60)
    .lean()
  const ids = events.flatMap(({ actor, target }) => [actor, target])
  const found = await s.users.find({ _id: { $in: ids } }, { name: 1 }).lean()
  const names = Object.fromEntries(found.map((u) => [u._id, u.name]))
  return events.map(({ _id, actor, target, action, at }) => ({
    id: String(_id),
    by: String(actor) === String(me._id) ? '' : names[actor] || 'A deleted account',
    name: names[target] || 'A deleted account',
    action,
    at: clock(at.getTime()).slice(0, 16),
  }))
}

/** Reads the admin again inside the transaction. Their own access may have ended a moment ago. */
async function asAdmin(s, session, req) {
  await lockAdmins(s, session)
  const { _id, epoch } = req.me
  const me = await s.users
    .findOne({ _id, epoch, ...active })
    .session(session)
    .lean()
  check(me && me.role !== 'Member', 'Administrator access required.', 403, 'ADMIN_ONLY')
  return me
}
const isFree = async (s, session, email) =>
  check(!(await s.users.exists({ email }).session(session)), taken, 409, 'EMAIL_TAKEN')

async function create(s, req) {
  const input = bodies.create.parse(req.body)
  const made = input.password ?? makePassword()
  const secret = await hash(made)
  return s.transaction(async (session) => {
    const me = await asAdmin(s, session, req)
    check(rolesFor(me).includes(input.role), only, 403, 'NOT_ALLOWED')
    await isFree(s, session, input.email)
    const [u] = await s.users.create([newAccount({ ...input, password: secret })], { session })
    await audit(s, session, me._id, u._id, 'create')
    return { person: person(u), password: made }
  })
}

/** What each action changes. It gives back the name it has in the history. */
const steps = {
  async edit(s, session, u, input, me) {
    const moved = input.email !== undefined && input.email !== u.email
    if (moved) {
      check(can(me, u, 'email'), only, 403, 'NOT_ALLOWED')
      await isFree(s, session, input.email)
      u.verified = false
      await s.tokens.deleteMany({ user: u._id }, { session })
      // Whoever reads the new inbox has not proven anything yet.
      await s.devices.updateMany({ user: u._id }, { $unset: { trustedUntil: 1 } }, { session })
    }
    // A code on its way to the old address or number must not open the account any more.
    if (moved || (input.phone !== undefined && input.phone !== u.phone)) await cancelCode(s, u._id, session)
    u.set(input)
    return moved ? 'email' : 'details'
  },
  /** Every request reads the role again, so nobody has to sign in again for this. */
  role(s, session, u, { role }) {
    u.role = role
    return role === 'Admin' ? 'promote' : 'demote'
  },
  async access(s, session, u, { on }) {
    u.on = on
    if (!on) await leave(s, session, u)
    return on ? 'access-on' : 'access-off'
  },
  async password(s, session, u, { secret }) {
    u.password = secret
    u.temporary = true
    await leave(s, session, u)
    return 'reset'
  },
  async devices(s, session, u) {
    await leave(s, session, u)
    return 'devices'
  },
  async remove(s, session, u) {
    u.removed = new Date()
    await leave(s, session, u)
    return 'remove'
  },
  restore(s, session, u) {
    u.removed = undefined
    return 'restore'
  },
  /** From here on it is as if the 30 days were over. */
  erase(s, session, u) {
    u.removed = new Date(0)
    return 'erase'
  },
}
async function leave(s, session, u) {
  u.epoch++
  await endAccess(s, session, u._id)
}

async function change(s, req, action) {
  const id = personId(req)
  check(!id.equals(req.me._id), 'Your own account cannot be changed here.', 403, 'NOT_ALLOWED')
  const input = bodies[action]?.parse(req.body) ?? {}
  let made
  if (action === 'password') {
    made = input.password ?? makePassword()
    input.secret = await hash(made)
  }
  const result = await s.transaction(async (session) => {
    const me = await asAdmin(s, session, req)
    const u = await s.users.findById(id).session(session)
    check(reaches(me, u), unknown, 404, 'NOT_FOUND')
    check(can(me, u, action), only, 403, 'NOT_ALLOWED')
    const deleted = ['restore', 'erase'].includes(action)
    check(
      !!u.removed === deleted,
      deleted ? 'This account was not deleted.' : 'Restore this account first.',
      409
    )
    if (revision(req) !== u.revision) conflict()
    const event = await steps[action](s, session, u, input, me)
    u.revision++
    await u.save({ session })
    await audit(s, session, me._id, id, event)
    return { person: person(u), ...(made ? { password: made } : {}) }
  })
  if (action === 'erase') await eraseAccount(s, id)
  return result
}
module.exports = { bodies, change, create, erasedOn, history, list, read }
