const argon = require('argon2')
const { z } = require('zod')
const { Types } = require('mongoose')
const { tints } = require('../../../Frontend/src/domain/people.js')
const { digest, token, check, conflict, revision } = require('../middlewares/access')
const email = z.string().trim().max(120).email().toLowerCase()
const name = z.string().trim().min(1).max(60)
const password = z.string().min(8).max(128)
const role = z.enum(['Admin', 'Member'])
const identity = z.strictObject({ email, name })
const hash = (value) =>
  argon.hash(value, { type: argon.argon2id, memoryCost: 19456, timeCost: 3, parallelism: 1 })
const profile = (u) => ({
  id: String(u._id),
  name: u.name,
  phone: u.phone || '',
  email: u.email,
  role: u.role,
  revision: u.revision,
  verified: u.verified,
})
const person = (u) => ({
  id: String(u._id),
  name: u.name,
  email: u.email,
  on: u.on,
  invited: u.invited,
  role: u.role,
  tint: u.tint,
  revision: u.revision,
})
const audit = (s, session, actor, target, action) =>
  s.audit.create([{ actor, target, action, at: new Date() }], { session })
async function issue(s, session, user, purpose, email) {
  const raw = token()
  await s.tokens.deleteMany({ user, purpose }, { session })
  await s.tokens.create(
    [
      {
        _id: digest(raw),
        purpose,
        user,
        email,
        expires: new Date(Date.now() + (purpose === 'invite' ? 24 * 60 : 20) * 60000),
      },
    ],
    { session }
  )
  return raw
}
async function bootstrap(s) {
  return s.transaction(async (session) => {
    await s.locks.updateOne({ _id: 'admins' }, { $inc: { rev: 1 } }, { upsert: true, session })
    check(!(await s.users.exists({}).session(session)), 'An administrator is already enrolled.', 409)
    return issue(s, session, null, 'setup')
  })
}
async function verify(s, me, value) {
  const { password } = await s.users.findById(me._id).select('+password').lean()
  check(
    typeof value === 'string' && value.length <= 128 && (await argon.verify(password, value)),
    'Check your current password.',
    403,
    'REAUTH'
  )
}
async function consume(s, purpose, body) {
  const input = z
    .strictObject({
      token: z.string().length(43),
      ...(purpose === 'setup' ? identity.shape : {}),
      ...(purpose === 'verify' ? {} : { password }),
    })
    .parse(body)
  const query = { _id: digest(input.token), purpose, expires: { $gt: new Date() } }
  const invalid = 'This link has expired or was already used.'
  check(await s.tokens.exists(query), invalid)
  const secret = input.password && (await hash(input.password))
  return s.transaction(async (session) => {
    const ticket = await s.tokens
      .findOneAndDelete({ ...query, expires: { $gt: new Date() } }, { session })
      .lean()
    check(ticket, invalid)
    if (purpose === 'setup') {
      await s.locks.updateOne({ _id: 'admins' }, { $inc: { rev: 1 } }, { session })
      check(!(await s.users.exists({}).session(session)), invalid)
      const id = new Types.ObjectId()
      await s.users.create(
        [
          {
            _id: id,
            name: input.name,
            email: input.email,
            phone: '',
            password: secret,
            role: 'Admin',
            on: true,
            invited: false,
            verified: false,
            epoch: 0,
            revision: 1,
            prefs: {},
            tint: 'car',
          },
        ],
        { session }
      )
      await audit(s, session, id, id, 'setup')
    } else {
      const user = ticket.user
      const patch =
        purpose === 'verify' ? { verified: true, email: ticket.email } : { password: secret, invited: false }
      const matched = await s.users.updateOne(
        { _id: user, on: true, invited: purpose === 'invite' },
        { $set: patch, $inc: { revision: 1, epoch: 1 } },
        { session }
      )
      check(matched.matchedCount, invalid)
      await s.tokens.deleteMany({ user }, { session })
      await s.sessions.deleteMany({ user }, { session })
      await audit(s, session, user, user, purpose)
    }
    return { ok: true }
  })
}
async function invite(s, req) {
  const input = identity.extend({ role: role.default('Member') }).parse(req.body)
  const id = new Types.ObjectId()
  return s.transaction(async (session) => {
    await assertAdmin(s, session, req)
    const [u] = await s.users.create(
      [
        {
          ...input,
          _id: id,
          phone: '',
          invited: true,
          verified: false,
          on: true,
          epoch: 0,
          revision: 1,
          prefs: {},
          tint: tints[id.id.at(-1) % tints.length],
        },
      ],
      { session }
    )
    const raw = await issue(s, session, id, 'invite')
    await audit(s, session, req.me._id, id, 'invite')
    return { person: person(u), raw }
  })
}
async function assertAdmin(s, session, req) {
  await s.locks.updateOne({ _id: 'admins' }, { $inc: { rev: 1 } }, { upsert: true, session })
  check(
    await s.users.exists({ _id: req.me._id, role: 'Admin', epoch: req.me.epoch, on: true }).session(session),
    'Administrator access required.',
    403
  )
}
/** The account in the address. Anything that cannot be one gets the same answer as an unknown one. */
function personId(req) {
  check(/^[0-9a-f]{24}$/.test(req.params.id), 'No such account.', 404)
  return new Types.ObjectId(req.params.id)
}
async function manage(s, req, action) {
  const id = personId(req)
  check(!id.equals(req.me._id), 'Your own access cannot be changed here.', 403)
  return s.transaction(async (session) => {
    await assertAdmin(s, session, req)
    const u = await s.users.findById(id).session(session)
    check(u, 'No such account.', 404)
    if (revision(req) !== u.revision) conflict()
    let raw
    if (action === 'role' || action === 'access') {
      const field = action === 'role' ? 'role' : 'on'
      const input = z.strictObject({ [field]: field === 'role' ? role : z.boolean() }).parse(req.body)
      u[field] = input[field]
      u.epoch++
      await s.sessions.deleteMany({ user: id }, { session })
      if (!u.on || action === 'role') await s.tokens.deleteMany({ user: id }, { session })
    } else {
      check(u.on, 'Enable this account first.')
      if (action === 'invitations') {
        check(u.invited, 'This account has already joined.')
        raw = await issue(s, session, id, 'invite')
      } else {
        check(!u.invited && u.verified, 'The owner must verify their email first.')
        raw = await issue(s, session, id, 'recover', u.email)
      }
    }
    u.revision++
    await u.save({ session })
    await audit(s, session, req.me._id, id, action)
    return { person: person(u), raw }
  })
}
module.exports = {
  profile,
  person,
  password,
  email,
  identity,
  hash,
  verify,
  issue,
  consume,
  invite,
  bootstrap,
  manage,
  personId,
  audit,
}
