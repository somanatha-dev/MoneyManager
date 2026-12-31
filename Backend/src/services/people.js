// The accounts of other people. Who may do what is written down in Frontend/src/domain/people.js.
const { randomInt } = require('node:crypto')
const { z } = require('zod')
const { Types } = require('mongoose')
const { clock } = require('../../../Frontend/src/domain/model.js')
const {
  byOwner,
  can,
  firstName,
  isSuper,
  keptFor,
  leads,
  rolesFor,
} = require('../../../Frontend/src/domain/people.js')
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
  movingOf,
  name,
  newAccount,
  password,
  phone,
} = require('./identity')
const { ask, forgetInbox, startAgain } = require('./moving')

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
  address: z.strictObject({ email }),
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
  ...movingOf(u),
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
const byOthers = { $expr: { $ne: ['$actor', '$target'] } }
/**
 * What admins did, newest first. Of what people do with their own account, only that they deleted it is here, and what they
 * answered about a new address.
 */
async function history(s, me, req) {
  const target = req.params.id && new Types.ObjectId((await read(s, me, req)).id)
  const events = await s.audit
    .find({
      ...(target ? { target } : {}),
      $or: [byOthers, { action: { $in: byOwner } }],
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

/** What admins did with one's own account. It does not say which of them. */
async function ownHistory(s, { _id }) {
  const events = await s.audit
    .find({ target: _id, ...byOthers })
    .sort({ at: -1 })
    .limit(60)
    .lean()
  return events.map(({ _id, action, at }) => ({
    id: String(_id),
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

/**
 * Whoever knows somebody's password can read everything in their account. So from the moment on when they have chosen one,
 * only they can choose the next.
 */
const onlyOwner = (u, what) => check(u.invited, what(firstName(u.name)), 409, 'IN_USE')

/** What each action changes. It gives back the name it has in the history. */
const steps = {
  async edit(s, session, u, input, me, config) {
    const { email: address = u.email, ...rest } = input
    const moved = address !== u.email
    const called = input.phone !== undefined && input.phone !== u.phone
    // On a server that sends text messages, whoever has the number can choose a new password.
    if (called && config.codes?.by === 'mobile')
      onlyOwner(u, (name) => `Codes go to this number, so only ${name} can change it, in Profile.`)
    if (moved) {
      check(can(me, u, 'email'), only, 403, 'NOT_ALLOWED')
      await ask(s, session, u, address, me)
      // Nobody has used the account yet, so there is nothing in it and nobody to ask.
      if (u.invited) {
        u.set({ email: address, verified: false, moving: undefined })
        await forgetInbox(s, session, u._id)
      }
    }
    if (called) await cancelCode(s, u._id, session)
    u.set(rest)
    return !moved ? 'details' : u.invited ? 'email' : 'address'
  },
  /** Another address, or the same one if nobody has confirmed it yet. Then codes may go there afterwards. */
  async address(s, session, u, input, me, config) {
    if (u.invited) return steps.edit(s, session, u, input, me, config)
    check(input.email !== u.email || !u.verified, 'Codes go to this address already.', 409)
    await ask(s, session, u, input.email, me)
    return 'address'
  },
  keepAddress(s, session, u) {
    check(u.moving, 'No new address waits for an answer.', 409)
    u.moving = undefined
    return 'address-back'
  },
  /** Every request reads the role again, so nobody has to sign in again for this. */
  role(s, session, u, { role }) {
    u.role = role
    return role === 'Admin' ? 'promote' : 'demote'
  },
  async access(s, session, u, { on }) {
    u.on = on
    if (on) startAgain(u)
    else await leave(s, session, u)
    return on ? 'access-on' : 'access-off'
  },
  async password(s, session, u, { secret }) {
    onlyOwner(
      u,
      (name) =>
        `Only ${name} can choose a new password now, with “Forgot your password?” on the sign-in page.`
    )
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
    startAgain(u)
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
  startAgain(u)
  await endAccess(s, session, u._id)
}

/** For the log. A message from the database can hold an address. */
const notSent = ({ name, message }) =>
  console.error('Notice not sent.', name.startsWith('Mongo') ? name : message)

async function change(s, req, action, config) {
  const id = personId(req)
  check(!id.equals(req.me._id), 'Your own account cannot be changed here.', 403, 'NOT_ALLOWED')
  const input = bodies[action]?.parse(req.body) ?? {}
  let made
  let notice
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
    const event = await steps[action](s, session, u, input, me, config)
    // Only to an inbox that is known to be theirs. Devices that are signed in show the question in any case.
    notice = event === 'address' && u.verified ? [u.email, movingOf(u).moving] : null
    u.revision++
    await u.save({ session })
    await audit(s, session, me._id, id, event)
    return { person: person(u), ...(made ? { password: made } : {}) }
  })
  if (action === 'erase') await eraseAccount(s, id)
  if (notice) config.addressNotice?.(...notice).catch(notSent)
  return result
}
module.exports = { bodies, change, create, erasedOn, history, list, ownHistory, read }
