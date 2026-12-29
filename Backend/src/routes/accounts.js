const { z } = require('zod')
const { rateLimit } = require('express-rate-limit')
const { token, check, fail, conflict, digest, revision, send, lifetimes } = require('../middlewares/access')
const { active, audit, cancelCode, consume, email, endAccess, hash } = require('../services/identity')
const { issue, matches, name, password, phone, profile, verify } = require('../services/identity')
const { isSuper } = require('../../../Frontend/src/domain/people.js')
const people = require('../services/people')
const { checkCode, limits, sendCode } = require('../services/recovery')
const login = z.strictObject({ email, password })
const preferences = z
  .strictObject({
    chart: z.enum(['Pace', 'Priority', 'Money flow']),
    dayFirst: z.boolean(),
    showDay: z.boolean(),
    showInsights: z.boolean(),
  })
  .partial()
const slow = (options) =>
  rateLimit({
    windowMs: 15 * 60000,
    limit: 25,
    standardHeaders: true,
    legacyHeaders: false,
    handler: () => fail(429, 'RATE_LIMIT', 'Wait before trying again.'),
    ...options,
  })
function routes(r, s, config, p) {
  // Account maintenance should not exhaust sign-in attempts.
  const enroll = slow()
  const sensitive = slow()
  const administrative = slow({ limit: 100 })
  const mailReady = () =>
    check(config.deliver, 'Email delivery has not been configured.', 503, 'MAIL_DISABLED')
  r.get('/auth/csrf', p.csrf)
  // Phones on one mobile network share an address, so only failed attempts count.
  const perAddress = slow({ skipSuccessfulRequests: true })
  // Someone who guesses from many addresses is still counted, by the account they are after.
  const perAccount = slow({
    skipSuccessfulRequests: true,
    windowMs: 60 * 60000,
    limit: () => config.guessesPerAccount ?? 50,
    standardHeaders: false,
    keyGenerator: ({ body }) => digest(String(body?.email).trim().toLowerCase()).toString('base64'),
  })
  r.post('/auth/sessions', perAddress, perAccount, async (req) => {
    const input = login.parse(req.body)
    const u = await s.users.findOne({ email: input.email }).select('+password').lean()
    const ok = await matches(u?.password, input.password)
    check(ok && u.on && !u.removed, 'Email or password is incorrect.', 401, 'SIGN_IN')
    const raw = token()
    const channel = req.native ? 'native' : 'web'
    const { idle, most } = lifetimes[channel]
    await s.sessions.create({
      _id: digest(raw),
      user: u._id,
      epoch: u.epoch,
      created: new Date(),
      expires: new Date(Date.now() + idle),
      channel,
    })
    if (!req.native) req.res.cookie('mm_sid', raw, { ...p.opts, maxAge: most })
    send(req, { me: profile(u), ...(req.native ? { token: raw } : {}) }, {}, 201)
  })
  // The answer is the same with and without an account, and does not wait to find out which it is.
  r.post('/auth/recovery', slow({ limit: () => config.codesPerAddress ?? 10 }), (req) => {
    const input = z.strictObject({ email }).parse(req.body)
    check(
      config.codes,
      'Codes are not set up on this server yet. An admin can give you a new password.',
      503,
      'CODES_OFF'
    )
    sendCode(s, config.codes, input.email).catch(({ name, message }) =>
      // A message from the database can hold its address.
      console.error('Code not sent.', name.startsWith('Mongo') ? name : message)
    )
    send(req, { by: config.codes.by, wait: limits.wait / 1000 }, {}, 202)
  })
  r.post('/auth/recovery/check', enroll, async (req) => {
    const input = z.strictObject({ email, code: z.string().regex(/^\d{6}$/) }).parse(req.body)
    send(req, await checkCode(s, input))
  })
  for (const [path, purpose] of [
    ['recovery/complete', 'recover'],
    ['email/confirm', 'verify'],
  ])
    r.post('/auth/' + path, enroll, async (req) => send(req, await consume(s, purpose, req.body)))
  r.use(p.authenticated)
  r.use(
    rateLimit({
      windowMs: 60000,
      limit: 300,
      standardHeaders: true,
      legacyHeaders: false,
      keyGenerator: (req) => String(req.me._id),
      handler: () => fail(429, 'RATE_LIMIT', 'Too many requests. Try again shortly.'),
    })
  )
  r.get('/auth/session', (req) => send(req, { me: profile(req.me) }))
  function clear(req) {
    req.res.clearCookie('mm_sid', p.opts)
  }
  r.delete('/auth/session', async (req) => {
    await s.sessions.deleteOne({ _id: req.session._id })
    clear(req)
    send(req, { ok: true })
  })
  // Instead of the one from an admin. Other devices are signed out, and this one carries on.
  r.put('/me/first-password', sensitive, async (req) => {
    const body = z.strictObject({ password }).parse(req.body)
    const { _id, epoch } = req.me
    check(req.me.temporary, 'You already have your own password.', 409)
    const { password: old } = await s.users.findById(_id).select('+password').lean()
    check(!(await matches(old, body.password)), 'Choose a different password from the one you were given.')
    const secret = await hash(body.password)
    const me = await s.transaction(async (session) => {
      const u = await s.users
        .findOneAndUpdate(
          { _id, epoch, ...active },
          { $set: { password: secret, temporary: false, invited: false }, $inc: { epoch: 1, revision: 1 } },
          { returnDocument: 'after', session }
        )
        .lean()
      if (!u) conflict()
      const here = req.session._id
      await endAccess(s, session, _id, here)
      await s.sessions.updateOne({ _id: here }, { $set: { epoch: u.epoch } }, { session })
      await audit(s, session, _id, _id, 'first')
      return u
    })
    send(req, { me: profile(me) })
  })
  r.use(p.chosen)
  r.get('/me', (req) => send(req, profile(req.me)))
  async function revoke(req, patch = {}) {
    const { _id, epoch } = req.me
    await s.transaction(async (session) => {
      const done = await s.users.updateOne(
        { _id, epoch },
        { $set: patch, $inc: { epoch: 1, revision: 1 } },
        { session }
      )
      if (!done.matchedCount) conflict()
      await endAccess(s, session, _id)
      await audit(s, session, _id, _id, patch.password ? 'password' : 'logout-all')
    })
    clear(req)
    send(req, { ok: true })
  }
  r.delete('/auth/sessions', (req) => revoke(req))
  r.put('/me/password', sensitive, async (req) => {
    const body = z.strictObject({ password, currentPassword: password }).parse(req.body)
    await verify(s, req.me, body.currentPassword)
    return revoke(req, { password: await hash(body.password) })
  })
  r.patch('/me', async (req) => {
    const body = z.strictObject({ name, phone }).partial().parse(req.body)
    const moved = body.phone !== undefined && body.phone !== req.me.phone
    // Codes for a new password go to this number, so it matters who changes it.
    check(!moved || p.isRecent(req), 'Confirm your password to change your number.', 403, 'REAUTH')
    const me = await s.users
      .findOneAndUpdate(
        { _id: req.me._id, revision: revision(req) },
        { $set: body, $inc: { revision: 1 } },
        { returnDocument: 'after' }
      )
      .lean()
    if (!me) conflict()
    if (moved) await cancelCode(s, me._id)
    send(req, profile(me))
  })
  r.post('/me/email-verifications', sensitive, async (req) => {
    mailReady()
    const body = z.strictObject({ email, currentPassword: password }).parse(req.body)
    await verify(s, req.me, body.currentPassword)
    check(!(await s.users.exists({ _id: { $ne: req.me._id }, email: body.email })), 'Email unavailable.', 409)
    const raw = await s.transaction((session) => issue(s, session, req.me._id, 'verify', body.email))
    try {
      await config.deliver(body.email, config.origin + '/account/verify#' + raw)
    } catch {
      await s.tokens.deleteOne({ _id: digest(raw) })
      fail(503, 'MAIL_FAILED', 'Could not send email. Try again.')
    }
    send(req, { pending: true })
  })
  r.get('/me/preferences', (req) => send(req, req.me.prefs || {}))
  r.patch('/me/preferences', async (req) => {
    const input = preferences.parse(req.body)
    const patch = Object.fromEntries(Object.entries(input).map(([k, v]) => ['prefs.' + k, v]))
    const u = await s.users.findByIdAndUpdate(req.me._id, { $set: patch }, { returnDocument: 'after' }).lean()
    send(req, u.prefs)
  })
  r.use('/admin', p.admin)
  const base = '/admin/people'
  r.get(base, async (req) => send(req, { people: await people.list(s, req.me) }))
  r.get(base + '/:id', async (req) => send(req, await people.read(s, req.me, req)))
  r.get(base + '/:id/history', async (req) => send(req, { events: await people.history(s, req.me, req) }))
  r.get('/admin/history', async (req) => {
    check(isSuper(req.me), 'Only the super admin can do this.', 403, 'NOT_ALLOWED')
    send(req, { events: await people.history(s, req.me, req) })
  })
  r.use('/admin', (req, res, next) => {
    check(req.method === 'GET' || p.isRecent(req), 'Sign in again for this action.', 403, 'REAUTH')
    next()
  })
  r.post(base, administrative, async (req) => send(req, await people.create(s, req), {}, 201))
  for (const [method, path, action] of [
    ['patch', '', 'edit'],
    ['put', '/role', 'role'],
    ['put', '/access', 'access'],
    ['put', '/password', 'password'],
    ['delete', '/sessions', 'devices'],
    ['delete', '', 'remove'],
    ['post', '/restore', 'restore'],
    ['post', '/erase', 'erase'],
  ])
    r[method](base + '/:id' + path, administrative, async (req) =>
      send(req, await people.change(s, req, action))
    )
}
module.exports = routes
