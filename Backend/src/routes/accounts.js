const { z } = require('zod')
const {
  appOf,
  cookie,
  cookieOf,
  token,
  check,
  fail,
  conflict,
  digest,
  revision,
  send,
  lifetimes,
  stillUsed,
} = require('../middlewares/access')
const { byPerson, limiter } = require('../middlewares/limits')
const {
  active,
  audit,
  cancelCode,
  consume,
  email,
  endAccess,
  giveMoneyAnAccount,
  hash,
  issue,
  matches,
  name,
  password,
  phone,
  profile,
  verify,
} = require('../services/identity')
const { text } = require('../services/validation')
const { isSuper } = require('../../../Frontend/src/domain/people.js')
const { forget } = require('../services/counting')
const devices = require('../services/devices')
const { leave } = require('../services/leaving')
const moving = require('../services/moving')
const overview = require('../services/overview')
const people = require('../services/people')
const reports = require('../services/reports')
const { running } = require('../services/running')
const { spaceOf } = require('../services/space')
const { checkCode, limits, sendCode } = require('../services/recovery')
const { newEnough, nothing } = require('../services/release')
const signin = require('../services/signin')
const rules = require('../services/rules')
const stopped = require('../services/stopped')

/** Phones say which one they are. The key is the one they were given the last time. */
const device = z
  .strictObject({ name: text().trim().max(40), key: z.string().length(43).optional() })
  .optional()
const ticket = z.string().length(43)
/** What each request may say. */
const bodies = {
  login: z.strictObject({ email, password, device }),
  /** Six digits from an email, or one of the codes on paper. `remember` is what somebody ticked in a browser. */
  signInCode: z.strictObject({
    ticket,
    code: text().trim().min(6).max(40),
    remember: z.boolean().default(false),
    device,
  }),
  codeAgain: z.strictObject({ ticket }),
  confirm: z.strictObject({ password }),
  verified: z.strictObject({ token: ticket }),
  recovered: z.strictObject({ token: ticket, password, device }),
  recovery: z.strictObject({ email }),
  code: z.strictObject({ email, code: z.string().regex(/^\d{6}$/) }),
  firstPassword: z.strictObject({ password }),
  newPassword: z.strictObject({ password, currentPassword: password }),
  me: z.strictObject({ name, phone }).partial(),
  leave: z.strictObject({
    password,
    code: z
      .string()
      .regex(/^\d{6}$/)
      .optional(),
  }),
  address: z.strictObject({ email, currentPassword: password }),
  /** An account of its own for the money of a super admin from before version 3. */
  apart: z.strictObject({ name, email, password }),
  /** Whether an address that the super admin entered is really theirs. */
  newAddress: z.strictObject({ email, agree: z.boolean() }),
  preferences: z
    .strictObject({
      dayFirst: z.boolean(),
      showDay: z.boolean(),
      showInsights: z.boolean(),
      chart: z.enum(['Pace', 'Priority', 'Money flow']),
      reports: z.boolean(),
      counted: z.boolean(),
    })
    .partial(),
}
/** For the log of the server. A message from the database can hold its address. */
const notSent =
  (what) =>
  ({ name, message }) =>
    console.error(what + ' not sent.', name.startsWith('Mongo') ? name : message)
const slow = (options) => limiter({ windowMs: 15 * 60000, limit: 25, standardHeaders: true, ...options })

function routes(r, s, config, p) {
  // Account maintenance should not exhaust sign-in attempts.
  const enroll = slow()
  const sensitive = slow({ keyGenerator: byPerson })
  const bySuper = slow({ limit: () => config.changesBySuper ?? 100, keyGenerator: byPerson })
  // These go to any address somebody types, so nobody may flood one, or use up the free emails of a day.
  const links = slow({ windowMs: 60 * 60000, limit: () => config.linksPerHour ?? 5, keyGenerator: byPerson })
  const mailReady = () =>
    check(config.deliver, 'Email delivery has not been configured.', 503, 'MAIL_DISABLED')
  r.get('/auth/csrf', p.csrf)
  // Phones ask this before anybody has signed in, so it says nothing about anybody.
  r.get('/app', (req) => void send(req, config.release ?? nothing))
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
  // An app that is too old is told so first. It would try again and again, and must not use up anybody's attempts.
  r.post('/auth/sessions', newEnough(config), perAddress, perAccount, async (req) => {
    const input = bodies.login.parse(req.body)
    const u = await s.users.findOne({ email: input.email }).select('+password').lean()
    const ok = await matches(u?.password, input.password)
    check(ok && u.on && !u.removed, 'Email or password is incorrect.', 401, 'SIGN_IN')
    await stopped.pass(s, config, req, u, 'locked')
    if (config.needsCode?.(u) && !(await devices.isTrusted(s, req, u._id, input.device))) {
      // Version 1 has no place to type a code. Phones that are signed in with it carry on.
      check(
        !req.native || input.device,
        'Install the new version of MoneyManager to sign in.',
        400,
        'UPDATE_APP'
      )
      return send(req, await signin.begin(s, config, req, u), {}, 202)
    }
    await stopped.pass(s, config, req, u)
    return enter(req, u, await devices.remember(s, req, u._id, input.device))
  })
  /** Everything is right, so this device is signed in from now on. */
  async function enter(req, u, { device, key }) {
    const raw = token()
    const channel = req.native ? 'native' : 'web'
    const { idle, most } = lifetimes[channel]
    const app = req.native && appOf(req)
    await s.sessions.create({
      _id: digest(raw),
      user: u._id,
      epoch: u.epoch,
      created: new Date(),
      expires: new Date(Date.now() + idle),
      seen: new Date(),
      channel,
      device,
      ...(app ? { app } : {}),
    })
    await stillUsed(s, u)
    if (!req.native) req.res.cookie(cookieOf('mm_sid', u._id), raw, { ...p.opts, maxAge: most })
    send(req, { me: profile(u), ...(req.native ? { token: raw } : {}), ...keyFor(req, u._id, key) }, {}, 201)
  }
  /** A browser keeps the key of its device in a cookie for each account, and a phone gets it in the answer. */
  function keyFor(req, user, key) {
    if (!key) return {}
    if (req.native) return { device: key }
    req.res.cookie(cookieOf('mm_device', user), key, { ...p.opts, maxAge: devices.keptFor })
    return {}
  }
  r.post('/auth/sessions/code', newEnough(config), perAddress, async (req) => {
    const input = bodies.signInCode.parse(req.body)
    const u = await signin.finish(s, input)
    await stopped.pass(s, config, req, u)
    const trust = req.native ? devices.trustedFor.native : input.remember && devices.trustedFor.web
    return enter(req, u, await devices.remember(s, req, u._id, input.device, trust))
  })
  r.post('/auth/sessions/code/again', enroll, async (req) => {
    send(req, await signin.again(s, config, req, bodies.codeAgain.parse(req.body).ticket), {}, 202)
  })
  // The answer is the same with and without an account, and does not wait to find out which it is.
  r.post('/auth/recovery', slow({ limit: () => config.codesPerAddress ?? 10 }), (req) => {
    const input = bodies.recovery.parse(req.body)
    check(
      config.codes,
      'Codes are not set up on this server yet. Ask the person who runs MoneyManager.',
      503,
      'CODES_OFF'
    )
    sendCode(s, config.codes, input.email).catch(notSent('Code'))
    send(req, { by: config.codes.by, wait: limits.wait / 1000 }, {}, 202)
  })
  r.post('/auth/recovery/check', enroll, async (req) => {
    send(req, await checkCode(s, bodies.code.parse(req.body)))
  })
  r.post('/auth/recovery/complete', enroll, async (req) => {
    const input = bodies.recovered.parse(req.body)
    const user = await consume(s, 'recover', input)
    // The code from the same inbox was right a moment ago. Signing in here does not ask for a second one.
    const isKnown = !req.native || input.device
    const { key } = isKnown ? await devices.remember(s, req, user, input.device, devices.justNow) : {}
    send(req, { ok: true, ...keyFor(req, user, key) })
  })
  r.post('/auth/email/confirm', enroll, async (req) => {
    await consume(s, 'verify', bodies.verified.parse(req.body))
    send(req, { ok: true })
  })
  // What a suspended person can still do. Nobody is signed in, so the ticket from above says who it is.
  r.post('/auth/stopped/backup', enroll, async (req) => send(req, await stopped.backup(s, req)))
  r.post('/auth/stopped/review', enroll, async (req) => {
    await stopped.review(s, req)
    send(req, { ok: true })
  })
  r.post('/auth/stopped/leave', enroll, async (req) => {
    const { ticket, password } = stopped.bodies.leave.parse(req.body)
    const me = await stopped.holderOf(s, req, ticket)
    // Whoever needs a code has typed one to get this ticket.
    send(req, await leave(s, { ...config, needsCode: undefined }, { me }, { password }))
  })
  r.use(p.authenticated)
  r.use(
    limiter({
      windowMs: 60000,
      limit: () => config.requestsPerMinute ?? 300,
      standardHeaders: true,
      keyGenerator: byPerson,
      message: 'Too many requests. Try again shortly.',
    })
  )
  r.get('/auth/session', (req) => send(req, { me: profile(req.me) }))
  function clear(req) {
    req.res.clearCookie(cookieOf('mm_sid', req.me._id), p.opts)
    // The one from before may belong to another account that is open in this browser.
    const old = cookie(req, 'mm_sid')
    if (old && digest(old).toString('hex') === req.session._id.toString('hex'))
      req.res.clearCookie('mm_sid', p.opts)
  }
  r.delete('/auth/session', async (req) => {
    await devices.leave(s, req)
    clear(req)
    send(req, { ok: true })
  })
  // Instead of the one that the super admin gave out. Other devices are signed out, and this one carries on.
  r.put('/me/first-password', sensitive, async (req) => {
    const body = bodies.firstPassword.parse(req.body)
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
      await endAccess(s, session, _id, req.session)
      await s.sessions.updateOne({ _id: req.session._id }, { $set: { epoch: u.epoch } }, { session })
      await audit(s, session, _id, _id, 'first')
      return u
    })
    send(req, { me: profile(me) })
  })
  r.use(p.chosen)
  r.get('/me', (req) => send(req, profile(req.me)))
  /** Before something important. It proves that this is still the same person, and nothing else changes. */
  r.post('/auth/confirm', sensitive, async (req) => {
    await verify(s, req.me, bodies.confirm.parse(req.body).password)
    await s.sessions.updateOne({ _id: req.session._id }, { $set: { confirmed: new Date() } })
    send(req, { ok: true })
  })
  async function revoke(req, patch = {}) {
    const { _id, epoch } = req.me
    // With a new password every session ends, but the device in their hands stays a known one.
    const { device } = patch.password ? req.session : {}
    await s.transaction(async (session) => {
      const done = await s.users.updateOne(
        { _id, epoch },
        { $set: patch, $inc: { epoch: 1, revision: 1 } },
        { session }
      )
      if (!done.matchedCount) conflict()
      await endAccess(s, session, _id, device && { device })
      if (device) await devices.trustJustNow(s, session, device)
      await audit(s, session, _id, _id, patch.password ? 'password' : 'logout-all')
    })
    clear(req)
    send(req, { ok: true })
  }
  r.delete('/auth/sessions', (req) => revoke(req))
  r.get('/auth/devices', async (req) => send(req, { devices: await devices.list(s, req) }))
  r.delete('/auth/devices', async (req) => {
    await devices.signOutOthers(s, req)
    send(req, { ok: true })
  })
  r.delete('/auth/devices/:id', async (req) => {
    await devices.signOut(s, req)
    send(req, { ok: true })
  })
  r.put('/me/password', sensitive, async (req) => {
    const body = bodies.newPassword.parse(req.body)
    await verify(s, req.me, body.currentPassword)
    return revoke(req, { password: await hash(body.password) })
  })
  r.patch('/me', async (req) => {
    const body = bodies.me.parse(req.body)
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
  /** The owner says whether the address that waits is theirs. Nobody has to type a password they may have forgotten. */
  r.put('/me/address', sensitive, async (req) =>
    send(req, profile(await moving.answer(s, req, bodies.newAddress.parse(req.body))))
  )
  r.get('/me/history', async (req) => send(req, { events: await people.ownHistory(s, req.me) }))
  /** Deletes their own account. Every device is signed out, and for 30 days it can be brought back. */
  r.delete('/me', sensitive, async (req) => {
    const answer = await leave(s, config, req, bodies.leave.parse(req.body))
    if (answer.step) return send(req, answer, {}, 202)
    clear(req)
    send(req, answer)
  })
  const forSuper = (req, res, next) => {
    check(isSuper(req.me), 'Only the super admin can do this.', 403, 'NOT_ALLOWED')
    next()
  }
  r.get('/me/recovery-codes', forSuper, async (req) =>
    send(req, { left: await signin.recoveryCodesLeft(s, req.me._id) })
  )
  r.post('/me/recovery-codes', forSuper, sensitive, async (req) => {
    check(p.isRecent(req), 'Confirm your password to see new codes.', 403, 'REAUTH')
    send(req, { codes: await signin.makeRecoveryCodes(s, req.me._id) }, {}, 201)
  })
  /** Afterwards this device is signed in to both: here as before, and with what comes back as the super admin. */
  r.post('/me/apart', forSuper, sensitive, async (req) => {
    const input = bodies.apart.parse(req.body)
    check(p.isRecent(req), 'Confirm your password first.', 403, 'REAUTH')
    const boss = await giveMoneyAnAccount(s, req.me, input)
    // It has just proven itself for the same address, so it needs no code the next time.
    const said = req.native ? { name: (await devices.nameOf(s, req)) ?? '' } : undefined
    const trust = req.native && devices.trustedFor.native
    return enter(req, boss, await devices.remember(s, req, boss._id, said, trust))
  })
  r.post('/me/email-verifications', sensitive, links, async (req) => {
    mailReady()
    const body = bodies.address.parse(req.body)
    await verify(s, req.me, body.currentPassword)
    check(!(await s.users.exists({ _id: { $ne: req.me._id }, email: body.email })), 'Email unavailable.', 409)
    const raw = await s.transaction((session) => issue(s, session, req.me._id, 'verify', body.email))
    try {
      await config.deliver(body.email, config.origin + '/account/verify#' + raw)
    } catch (error) {
      notSent('Link')(error)
      await s.tokens.deleteOne({ _id: digest(raw) })
      fail(503, 'MAIL_FAILED', 'Could not send email. Try again.')
    }
    send(req, { pending: true })
  })
  r.get('/me/preferences', (req) => send(req, req.me.prefs || {}))
  r.patch('/me/preferences', async (req) => {
    const input = bodies.preferences.parse(req.body)
    const patch = Object.fromEntries(Object.entries(input).map(([k, v]) => ['prefs.' + k, v]))
    const u = await s.users.findByIdAndUpdate(req.me._id, { $set: patch }, { returnDocument: 'after' }).lean()
    if (input.counted === false) await forget(s, u._id)
    send(req, u.prefs)
  })
  const hour = 60 * 60000
  const reported = limiter({
    windowMs: hour,
    limit: () => config.reportsPerHour ?? 10,
    keyGenerator: byPerson,
  })
  r.post('/reports', reported, async (req) => {
    await reports.fromApp(s, req, reports.bodies.report.parse(req.body))
    send(req, { ok: true }, {}, 202)
  })
  r.use('/admin', p.control)
  const base = '/admin/people'
  r.get(base, async (req) => send(req, { people: await people.list(s, req.me, config.release, req.today) }))
  r.get(base + '/:id', async (req) => send(req, await people.read(s, req.me, req)))
  r.get(base + '/:id/history', async (req) => send(req, { events: await people.history(s, req.me, req) }))
  r.get('/admin/history', async (req) => send(req, { events: await people.history(s, req.me, req) }))
  r.get('/admin/overview', async (req) => send(req, await overview.read(s, config, req.today)))
  r.get('/admin/server', async (req) => send(req, await running(config)))
  // Before the rule below: nobody has to type a password to tick off a report.
  r.get('/admin/reports', async (req) => {
    // How full the database is belongs to what may go wrong next. Without an answer the list is still useful.
    const [list, space] = await Promise.all([reports.list(s), spaceOf(s).catch(() => undefined)])
    send(req, { reports: list, ...(space ? { space } : {}) })
  })
  r.get('/admin/reports/:id', async (req) => send(req, await reports.read(s, req)))
  r.patch('/admin/reports/:id', async (req) => send(req, await reports.change(s, req)))
  r.delete('/admin/reports/:id', async (req) => {
    await reports.remove(s, req)
    send(req, { ok: true })
  })
  // Neither does a switch or a limit, which one more tap puts back.
  for (const path of ['/admin/rules', base + '/:id/rules']) {
    r.get(path, async (req) => send(req, await rules.read(s, req)))
    r.patch(path, async (req) => send(req, await rules.change(s, req)))
  }
  r.use('/admin', (req, res, next) => {
    check(req.method === 'GET' || p.isRecent(req), 'Sign in again for this action.', 403, 'REAUTH')
    next()
  })
  r.post(base, bySuper, async (req) => send(req, await people.create(s, req), {}, 201))
  for (const [method, path, action] of [
    ['patch', '', 'edit'],
    ['put', '/access', 'access'],
    ['put', '/stopped', 'stop'],
    ['put', '/password', 'password'],
    ['put', '/address', 'address'],
    ['delete', '/address', 'keepAddress'],
    ['delete', '/sessions', 'devices'],
    ['delete', '', 'remove'],
    ['post', '/restore', 'restore'],
    ['post', '/erase', 'erase'],
  ])
    r[method](base + '/:id' + path, bySuper, async (req) =>
      send(req, await people.change(s, req, action, config))
    )
  // The next files are about money, and would say something else about it.
  r.use('/admin', () => fail(404, 'NOT_FOUND', 'Unknown API route.'))
}
module.exports = routes
module.exports.bodies = bodies
