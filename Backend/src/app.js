const express = require('express')
const compression = require('compression')
const helmet = require('helmet')
const { rateLimit } = require('express-rate-limit')
const path = require('node:path')
const fs = require('node:fs')
const { clock } = require('../../Frontend/src/domain/model.js')
const { policies, errors, randomUUID, fail } = require('./middlewares/access')
function createApp(s, config) {
  const app = express(),
    p = policies(s, config)
  app.disable('x-powered-by')
  app.disable('etag')
  app.enable('strict routing')
  // The server only listens on this computer, so a proxy here is the only one it believes.
  app.set('trust proxy', 'loopback')
  app.use(
    helmet({
      contentSecurityPolicy: false,
      strictTransportSecurity: config.origin.startsWith('https:'),
      crossOriginOpenerPolicy: { policy: 'same-origin' },
    })
  )
  app.use((req, res, next) => {
    req.requestId = randomUUID()
    req.now = clock(config.now?.() ?? Date.now())
    req.today = req.now.slice(0, 10)
    res.set({
      'Cache-Control': 'no-store',
      'X-Request-ID': req.requestId,
      'Content-Security-Policy':
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; frame-ancestors 'none'; base-uri 'none'",
    })
    next()
  })
  const api = express.Router({ strict: true, caseSensitive: true })
  app.use('/api/v1', api)
  api.get('/health/live', (req, res) => res.json({ live: true }))
  api.get('/health/ready', async (req, res) => {
    let ready = false
    try {
      ready = (await s.db.db.admin().command({ hello: 1 })).isWritablePrimary === true
    } catch {}
    res.status(ready ? 200 : 503).json({ ready })
  })
  // A long ledger is about a tenth of its size this way. Small answers are sent as they are.
  api.use(compression({ threshold: 4096 }))
  // By address, for callers who are not signed in. Many people can share one address, so once they are
  // known they are counted one by one instead. See routes/accounts.js.
  api.use(
    rateLimit({
      windowMs: 60000,
      limit: 600,
      standardHeaders: false,
      legacyHeaders: false,
      skipSuccessfulRequests: true,
      requestWasSuccessful: (req) => !!req.me,
      handler: () => fail(429, 'RATE_LIMIT', 'Too many requests. Try again shortly.'),
    })
  )
  api.use(p.guard)
  // Room for a backup of the largest ledger.
  api.use('/imports/validate', express.json({ limit: '40mb' }))
  api.use(express.json({ limit: '64kb' }))
  require('./routes/accounts')(api, s, config, p)
  require('./controllers/ledger')(api, s)
  api.use(() => fail(404, 'NOT_FOUND', 'Unknown API route.'))
  require('./controllers/accountPages')(app)
  const dist = path.resolve(__dirname, '../../Frontend/dist')
  app.get(['/', '/index.html', '/demo'], (req, res) => {
    if (!fs.existsSync(path.join(dist, 'index.html'))) return res.status(503).send('Build Frontend first.')
    const nonce = randomUUID()
    res.set(
      'Content-Security-Policy',
      res
        .get('Content-Security-Policy')
        .replace("script-src 'self'", "script-src 'self' 'nonce-" + nonce + "'")
    )
    const mode = req.path === '/demo' ? 'demo' : 'personal'
    res.send(
      fs
        .readFileSync(path.join(dist, 'index.html'), 'utf8')
        .replace('<html ', '<html data-server="' + mode + '" ')
        .replaceAll('<script>', '<script nonce="' + nonce + '">')
    )
  })
  app.use(express.static(dist, { index: false, redirect: false, dotfiles: 'deny' }))
  app.use(errors)
  return app
}
module.exports = { createApp }
