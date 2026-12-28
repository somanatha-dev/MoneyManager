const { z } = require('zod')
const argon = require('argon2')
const { rateLimit } = require('express-rate-limit')
const { digest, token, check, fail, conflict, revision, send, lifetimes } = require('../middlewares/access')
const {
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
  manage,
  personId,
  audit,
} = require('../services/identity')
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
  const fake = hash(token())
  // Enrollment and account maintenance should not exhaust sign-in attempts.
  const enroll = slow()
  const sensitive = slow()
  const administrative = slow()
  const link = (path, raw) => config.origin + '/account/' + path + '#' + raw
  const mailReady = () =>
    check(config.deliver, 'Email delivery has not been configured.', 503, 'MAIL_DISABLED')
  async function deliver(to, purpose, raw) {
    try {
      await config.deliver(to, purpose, link(purpose, raw))
    } catch {
      await s.tokens.deleteOne({ _id: digest(raw) })
      fail(503, 'MAIL_FAILED', 'Could not send email. Try again.')
    }
  }
  r.get('/auth/csrf', p.csrf)
  // Phones on one mobile network share an address, so only failed attempts count.
  r.post('/auth/sessions', slow({ skipSuccessfulRequests: true }), async (req) => {
    const input = login.parse(req.body)
    const u = await s.users.findOne({ email: input.email }).select('+password').lean()
    const ok = await argon.verify(u?.password || (await fake), input.password)
    check(ok && u?.on && !u.invited, 'Email or password is incorrect.', 401, 'SIGN_IN')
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
  for (const [path, purpose] of [
    ['setup', 'setup'],
    ['invitations/accept', 'invite'],
    ['recovery/complete', 'recover'],
    ['email/confirm', 'verify'],
  ]) {
    r.post('/auth/' + path, enroll, async (req) => send(req, await consume(s, purpose, req.body)))
  }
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
  r.get('/me', (req) => send(req, profile(req.me)))
  function clear(req) {
    req.res.clearCookie('mm_sid', p.opts)
  }
  r.delete('/auth/session', async (req) => {
    await s.sessions.deleteOne({ _id: req.session._id })
    clear(req)
    send(req, { ok: true })
  })
  async function revoke(req, patch = {}) {
    const { _id, epoch } = req.me
    await s.transaction(async (session) => {
      const done = await s.users.updateOne(
        { _id, epoch },
        { $set: patch, $inc: { epoch: 1, revision: 1 } },
        { session }
      )
      if (!done.matchedCount) conflict()
      await s.sessions.deleteMany({ user: _id }, { session })
      await s.tokens.deleteMany({ user: _id }, { session })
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
    const body = z
      .strictObject({ name: identity.shape.name, phone: z.string().trim().max(20) })
      .partial()
      .parse(req.body)
    const me = await s.users
      .findOneAndUpdate(
        { _id: req.me._id, revision: revision(req) },
        { $set: body, $inc: { revision: 1 } },
        { returnDocument: 'after' }
      )
      .lean()
    if (!me) conflict()
    send(req, profile(me))
  })
  r.post('/me/email-verifications', sensitive, async (req) => {
    mailReady()
    const body = z.strictObject({ email, currentPassword: password }).parse(req.body)
    await verify(s, req.me, body.currentPassword)
    check(!(await s.users.exists({ _id: { $ne: req.me._id }, email: body.email })), 'Email unavailable.', 409)
    const raw = await s.transaction((session) => issue(s, session, req.me._id, 'verify', body.email))
    await deliver(body.email, 'verify', raw)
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
  r.get(base, async (req) => {
    const q = z.string().max(120).default('').parse(req.query.q).trim().toLowerCase()
    const people = (
      await s.users
        .find({ _id: { $ne: req.me._id } })
        .select('name email on invited role tint revision')
        .lean()
    )
      .map(person)
      .filter((x) => (x.name + ' ' + x.email).toLowerCase().includes(q))
    send(req, { people, enabled: people.filter((x) => x.on).length })
  })
  r.get(base + '/:id', async (req) => {
    const u = await s.users.findById(personId(req)).lean()
    check(u, 'No such account.', 404)
    send(req, person(u))
  })
  r.use('/admin', (req, res, next) => {
    const recent = Date.now() - req.session.created.getTime() < 15 * 60000
    check(req.method === 'GET' || recent, 'Sign in again for this action.', 403, 'REAUTH')
    next()
  })
  r.post(base, administrative, async (req) => {
    const { person, raw } = await invite(s, req)
    send(req, { person, link: link('invite', raw) }, {}, 201)
  })
  for (const action of ['role', 'access', 'invitations', 'recovery']) {
    r[['role', 'access'].includes(action) ? 'put' : 'post'](
      base + '/:id/' + action,
      administrative,
      async (req) => {
        if (action === 'recovery') mailReady()
        const { person, raw } = await manage(s, req, action)
        if (action === 'recovery') await deliver(person.email, 'recover', raw)
        send(req, { person, ...(action === 'invitations' ? { link: link('invite', raw) } : {}) })
      }
    )
  }
}
module.exports = routes
