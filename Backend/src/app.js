const express = require('express')
const compression = require('compression')
const helmet = require('helmet')
const path = require('node:path')
const fs = require('node:fs')
const { setTimeout: wait } = require('node:timers/promises')
const { clock } = require('../../Frontend/src/domain/model.js')
const { policies, errors, randomUUID, fail } = require('./middlewares/access')
const { limiter } = require('./middlewares/limits')
const { watchAnswers } = require('./services/counting')
const { fromServer } = require('./services/reports')
const keep = (res) => res.set('Cache-Control', 'public, max-age=31536000, immutable')
const keepForADay = (res) => res.set('Cache-Control', 'public, max-age=86400')
/** What a page may load and do. Whatever is not named is refused. Tags inside the page itself need the `nonce`. */
function rules(nonce) {
  const own = "'self'" + (nonce ? ` 'nonce-${nonce}'` : '')
  return [
    "default-src 'none'",
    'script-src ' + own,
    'style-src ' + own,
    "img-src 'self' data:",
    ...["font-src 'self'", "connect-src 'self'", "manifest-src 'self'", "form-action 'self'"],
    ...["object-src 'none'", "frame-ancestors 'none'", "base-uri 'none'"],
  ].join('; ')
}
function createApp(s, config) {
  const app = express(),
    p = policies(s, config)
  app.locals.mistake = (err, req) => void fromServer(s, err, req).catch(() => {})
  app.disable('x-powered-by')
  app.disable('etag')
  app.enable('strict routing')
  // Whose word counts for the address of a caller. While developing that is only a proxy on this computer.
  app.set('trust proxy', config.trustProxy ?? 'loopback')
  app.use(
    helmet({
      contentSecurityPolicy: false,
      strictTransportSecurity: config.origin.startsWith('https:'),
      crossOriginOpenerPolicy: { policy: 'same-origin' },
      xFrameOptions: { action: 'deny' },
    })
  )
  app.use((req, res, next) => {
    req.requestId = randomUUID()
    req.now = clock(config.now?.() ?? Date.now())
    req.today = req.now.slice(0, 10)
    res.set({
      'Cache-Control': 'no-store',
      'X-Request-ID': req.requestId,
      'Content-Security-Policy': rules(),
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
    })
    next()
  })
  const api = express.Router({ strict: true, caseSensitive: true })
  app.use('/api/v1', api)
  api.use(watchAnswers(s))
  // It also tells callers their own address. If that is not theirs, TRUST_PROXY is wrong. The version is the commit it
  // was built from, so that anybody can see whether a new one has arrived. `email` says whether codes can be sent.
  const { version = 'local', email = () => 'off' } = config
  api.get('/health/live', (req, res) => res.json({ live: true, version, email: email(), you: req.ip }))
  // A long ledger is about a tenth of its size this way. Small answers are sent as they are.
  api.use(compression({ threshold: 4096 }))
  // By address, for callers who are not signed in. Many people can share one address, so once they are
  // known they are counted one by one instead. See routes/accounts.js.
  api.use(
    limiter({
      windowMs: 60000,
      limit: 600,
      skipSuccessfulRequests: true,
      requestWasSuccessful: (req) => !!req.me,
      message: 'Too many requests. Try again shortly.',
    })
  )
  // A host asks this every few seconds and wants an answer at once, also when the database does not give one.
  const isReady = async () => (await s.db.db.admin().command({ hello: 1 })).isWritablePrimary === true
  api.get('/health/ready', async (req, res) => {
    const ready = await Promise.race([isReady(), wait(3000, false, { ref: false })]).catch(() => false)
    res.status(ready ? 200 : 503).json({ ready })
  })
  api.use(p.guard)
  // A backup is much larger, so it is only read once it is known who sends it. See controllers/ledger.js.
  const small = express.json({ limit: '64kb' })
  api.use((req, res, next) => (req.path === '/imports/validate' ? next() : small(req, res, next)))
  require('./routes/accounts')(api, s, config, p)
  require('./controllers/ledger')(api, s, p)
  require('./controllers/exports')(api, s, config, p)
  require('./controllers/assistant')(api, s, config)
  api.use(() => fail(404, 'NOT_FOUND', 'Unknown API route.'))
  // After a move, whoever opens a page at the old address is led to the new one. That may never happen to `/api/v1`:
  // phones with an older version only know the old address, and a page that is still open there has to be able to save.
  app.get(/^\/(?:index\.html|account\/[a-z]+)?$/, (req, res, next) => {
    const { oldOrigin, origin } = config
    const isOld = oldOrigin && oldOrigin !== origin && req.host === new URL(oldOrigin).host
    return isOld ? res.redirect(origin + req.originalUrl) : next()
  })
  require('./controllers/accountPages')(app)
  const dist = config.website ?? path.resolve(__dirname, '../../Frontend/dist')
  const readPage = () => {
    try {
      return fs.readFileSync(path.join(dist, 'index.html'), 'utf8')
    } catch {
      return ''
    }
  }
  // On a host it never changes while the server runs. Here, the website may be built again at any time.
  const page = config.production && readPage()
  app.use(compression())
  app.get(['/', '/index.html'], (req, res) => {
    const html = page || readPage()
    if (!html) return res.status(503).send('Build Frontend first.')
    const nonce = randomUUID()
    res.set('Content-Security-Policy', rules(nonce))
    res.send(html.replace(/<(script|style)>/g, `<$1 nonce="${nonce}">`))
  })
  // Only for services/where.js.
  app.use('/assets', (req, res, next) => (req.path.endsWith('.map') ? res.sendStatus(404) : next()))
  // The name of a built file says what is in it, and the fonts never change. A browser asks for each only once.
  for (const name of ['assets', 'fonts'])
    app.use(
      '/' + name,
      express.static(path.join(dist, name), { cacheControl: false, setHeaders: keep, redirect: false })
    )
  // The icon and robots.txt keep their names when they change.
  const oneDay = { cacheControl: false, setHeaders: keepForADay }
  app.use(express.static(dist, { ...oneDay, index: false, redirect: false, dotfiles: 'deny' }))
  app.use(errors)
  return app
}
module.exports = { createApp }
