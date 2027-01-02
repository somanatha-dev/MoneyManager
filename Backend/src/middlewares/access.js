const { createHash, randomBytes, randomUUID } = require('node:crypto')
const { z } = require('zod')
const { isControl, isSuper } = require('../../../Frontend/src/domain/people.js')
const { stoppedNow } = require('../../../Frontend/src/domain/stopped.js')
const digest = (s) => createHash('sha256').update(s).digest()
const token = () => randomBytes(32).toString('base64url')
/** `more` is what an app needs for the next step, such as what a suspended person can still do. */
function fail(status, code, message, more) {
  throw Object.assign(Error(message), { code, status, public: true, more })
}
function check(ok, message = 'Check the submitted fields.', status = 422, code = 'INVALID') {
  if (!ok) fail(status, code, message)
}
const conflict = () => fail(412, 'STALE', 'This changed on another device. Review your draft and retry.')
function revision(req) {
  const v = req.get('if-match')
  if (!v) fail(428, 'REVISION_REQUIRED', 'Reload before saving.')
  check(/^"\d{1,12}"$/.test(v), 'Invalid revision.')
  return Number(v.slice(1, -1))
}
function send(req, data, meta = {}, status = 200) {
  const res = req.res
  if (meta.revision != null) res.set('ETag', '"' + meta.revision + '"')
  return res.status(status).json({ data, meta: { ...meta, requestId: req.requestId, asOf: req.now } })
}
/** What is said about an error that is not one of our own. Its own words could give something away. */
const told = {
  400: ['MALFORMED', 'Invalid request.'],
  409: ['CONFLICT', 'This record already exists.'],
  413: ['TOO_LARGE', 'File too large.'],
  415: ['MEDIA_TYPE', 'JSON required.'],
  422: ['INVALID', 'Check the submitted fields.'],
  500: ['INTERNAL', 'Could not complete the request.'],
  503: ['UNAVAILABLE', 'Database unavailable. Try again.'],
}
/** The database is the only thing a request waits for that can break off like this. */
const brokenOff = new Set(['ECONNRESET', 'ECONNREFUSED', 'EPIPE', 'ETIMEDOUT'])
function statusOf(err) {
  if (err instanceof z.ZodError) return 422
  if (err.code === 11000) return 409
  if (err.name?.startsWith('Mongo') || brokenOff.has(err.code)) return 503
  // Express says this about a body it cannot read, an address with a broken "%" and the like.
  if (err.status >= 400 && err.status < 500) return err.status
  // Lists inside lists, thousands of them deep.
  if (err instanceof RangeError && err.message.includes('call stack')) return 400
  return 500
}
/** Where something went wrong, without its message, because that could hold what someone typed. */
const placeOf = (err) =>
  err.stack
    ?.match(/\n +at .+/g)
    ?.slice(0, 3)
    .join('')
    .replace(/\s+/g, ' ') ?? ''
function errors(err, req, res, next) {
  if (res.headersSent) return next(err)
  const status = err.public ? err.status : statusOf(err)
  const [code, message] = err.public ? [err.code, err.message] : (told[status] ?? told[400])
  // A real mistake of ours, see services/reports.js. Everything else says what is wrong by itself.
  if (status === 500 && !err.public) req.app.locals.mistake?.(err, req)
  if (status >= 500 && !err.public)
    console.error(req.requestId, err.name, err.code || '', status === 500 ? placeOf(err) : '')
  const fields = err instanceof z.ZodError ? err.issues.slice(0, 12).map((i) => i.path.join('.')) : undefined
  res.status(status).json({
    error: {
      ...{ code, message, fields },
      ...(err.public ? err.more : {}),
      ...{ requestId: req.requestId, retryable: status >= 500 },
    },
  })
}
function cookie(req, name) {
  return req
    .get('cookie')
    ?.split(/;\s*/)
    .find((x) => x.startsWith(name + '='))
    ?.slice(name.length + 1)
}
/**
 * A browser can be signed in to several accounts at once. Each has cookies of its own: `mm_sid_` and the id of the account.
 * Before that there was only `mm_sid`, which counts until it ends.
 */
const cookieOf = (name, id) => `${name}_${id}`
/** The key of the account that a page asks for. Without a name it has to be the only one there is. */
function sidOf(req) {
  const who = req.get('x-account')
  if (/^[0-9a-f]{24}$/.test(who ?? '')) return cookie(req, cookieOf('mm_sid', who)) ?? cookie(req, 'mm_sid')
  const all = [...(req.get('cookie') ?? '').matchAll(/(?:^|;\s*)mm_sid(?:_[0-9a-f]{24})?=([^;]*)/g)]
  return all.length === 1 ? all[0][1] : undefined
}
/** The version of the phone app that asks, "2.0.0 (12)". Version 1 does not say it. */
const appOf = (req) => /^(?:android|ios) (\S{1,20} \(\w{1,9}\))/.exec(req.get('x-app') ?? '')?.[1]
/** Somebody uses the account, so an address that waits for an answer goes on waiting. See services/moving.js. */
const stillUsed = (s, { _id, moving }) =>
  moving &&
  s.users.updateOne({ _id, 'moving.since': { $exists: true } }, { $set: { 'moving.since': new Date() } })
const minute = 60000,
  hour = 60 * minute,
  dayLong = 86400000
/**
 * How long a session lasts without use, and at most. A browser may be shared. A phone has its own lock and
 * keeps its key in the system's secure storage, so it stays signed in like other money apps.
 */
const lifetimes = {
  web: { idle: 30 * minute, most: 7 * dayLong },
  native: { idle: 30 * dayLong, most: 180 * dayLong },
}
function policies(store, config) {
  const opts = {
    sameSite: 'strict',
    secure: config.origin.startsWith('https:'),
    httpOnly: true,
    path: '/',
  }
  function csrf(req, res) {
    const prior = cookie(req, 'mm_csrf')
    const nonce = /^[a-zA-Z0-9_-]{43}$/.test(prior || '') ? prior : token()
    res.cookie('mm_csrf', nonce, opts)
    send(req, { csrf: nonce })
  }
  function guard(req, res, next) {
    const auth = req.get('authorization')
    // A host in front of this server may give a phone cookies of its own, so only the ones from here say "browser".
    req.native =
      !req.get('origin') &&
      !req.get('sec-fetch-site') &&
      !/(?:^|;\s*)mm_(?:sid|csrf)/.test(req.get('cookie') ?? '') &&
      (auth?.startsWith('Bearer ') || req.get('x-client') === 'native')
    if (!['GET', 'HEAD'].includes(req.method) && !req.native) {
      const nonce = cookie(req, 'mm_csrf')
      const origin = req.get('origin')
      // A page that was opened before the website moved may still save. The apps drop what the server refuses.
      const ours = [config.origin, config.oldOrigin, ...(config.devOrigins ?? [])]
      const trusted = !!origin && ours.includes(origin)
      check(
        trusted && nonce && nonce === req.get('x-csrf-token'),
        'Refresh this page and try again.',
        403,
        'CSRF'
      )
      check(
        req.is('application/json') || !Number(req.get('content-length')),
        'JSON required.',
        415,
        'MEDIA_TYPE'
      )
    }
    next()
  }
  /** The session, its owner and the head of their ledger, in one trip to the database. */
  async function open(raw, channel, today) {
    const now = Date.now()
    const [session] = await store.sessions.aggregate([
      {
        $match: {
          _id: digest(raw),
          channel,
          expires: { $gt: new Date(now) },
          created: { $gt: new Date(now - lifetimes[channel].most) },
        },
      },
      {
        $lookup: {
          from: store.users.collection.name,
          localField: 'user',
          foreignField: '_id',
          pipeline: [{ $project: { password: 0 } }],
          as: 'owner',
        },
      },
      {
        $lookup: {
          from: store.ledgers.collection.name,
          localField: 'user',
          foreignField: 'owner',
          pipeline: [{ $match: { state: 'active' } }],
          as: 'ledger',
        },
      },
    ])
    const me = session?.owner[0]
    return me?.on && !me.removed && !stoppedNow(me.stopped, today) && me.epoch === session.epoch
      ? { session, me, ledger: session.ledger[0] }
      : {}
  }
  async function authenticated(req, res, next) {
    const channel = req.native ? 'native' : 'web'
    const raw = req.native ? req.get('authorization')?.slice(7) : sidOf(req)
    const { session, me, ledger } = raw ? await open(raw, channel, req.today) : {}
    if (!me || (req.get('x-account') && req.get('x-account') !== String(me._id)))
      fail(401, 'AUTH_REQUIRED', 'Please sign in again.')
    // A browser asks for news by itself, so that alone does not keep it signed in.
    req.byItself =
      !req.native && (req.path === '/ledger/changes' || (req.path === '/bootstrap' && !!req.query.since))
    const { idle } = lifetimes[channel]
    const now = Date.now()
    const isOld = session.expires.getTime() - now < idle / 2
    const app = req.native ? appOf(req) : undefined
    // For the list of devices, once an hour is enough.
    const isNews = now - (session.seen ?? session.created).getTime() > hour || (app && app !== session.app)
    if ((isOld || isNews) && !req.byItself) {
      const news = { seen: new Date(now), ...(app ? { app } : {}) }
      if (isOld) news.expires = new Date(now + idle)
      await store.sessions.updateOne({ _id: session._id }, { $set: news })
      await stillUsed(store, me)
    }
    Object.assign(req, { me, session, ledger })
    next()
  }
  // ---- The border. On one side is the super admin, on the other everybody's money. Nobody is on both.

  /** For everything under `/admin`, see routes/accounts.js. */
  function control(req, res, next) {
    if (!isSuper(req.me)) fail(403, 'ADMIN_ONLY', 'Only the super admin can do this.')
    next()
  }
  /** For everything that has to do with money, see controllers/ledger.js. */
  function money(req, res, next) {
    if (isControl(req.me, req.ledger))
      fail(
        403,
        'CONTROL',
        'There is no money in the super admin account. Switch to your own account for that.'
      )
    next()
  }
  /** With a password that someone else chose, the only thing to do is to choose another one. */
  function chosen(req, res, next) {
    if (req.me.temporary) fail(403, 'NEW_PASSWORD', 'Choose your own password first.')
    next()
  }
  /** Some things need a password that was typed a moment ago, and not just a browser that was left open. */
  const isRecent = ({ session: { created, confirmed } }) =>
    Date.now() - Math.max(created, confirmed ?? 0) < 15 * minute
  return { opts, guard, csrf, authenticated, chosen, control, money, isRecent }
}
module.exports = {
  appOf,
  cookie,
  cookieOf,
  randomUUID,
  token,
  digest,
  fail,
  check,
  conflict,
  revision,
  send,
  errors,
  lifetimes,
  stillUsed,
  policies,
}
