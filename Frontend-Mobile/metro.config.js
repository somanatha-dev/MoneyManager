const http = require('node:http')
const { getDefaultConfig } = require('expo/metro-config')

// A phone already reaches this computer to load the app. Its requests to the backend take the same way, so the
// backend itself never has to be opened to the network. This is only for development.
const backend = new URL(process.env.BACKEND_URL || 'http://127.0.0.1:4080')
const passedOn = [
  'authorization',
  'content-type',
  'content-length',
  'accept-encoding',
  'idempotency-key',
  'if-match',
  'x-app',
]

function askBackend(req, res) {
  const headers = { 'x-client': 'native', 'x-forwarded-for': req.socket.remoteAddress || '' }
  for (const name of [...passedOn, 'x-account']) if (req.headers[name]) headers[name] = req.headers[name]
  const { hostname, port } = backend
  const sent = http.request({ hostname, port, path: req.url, method: req.method, headers }, (answer) => {
    res.writeHead(answer.statusCode, answer.headers)
    answer.pipe(res)
  })
  sent.on('error', () => {
    if (res.headersSent) return res.destroy()
    res.writeHead(502, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ error: { code: 'NO_BACKEND', message: 'The backend is not running on the computer.' } }))
  })
  req.pipe(sent)
}

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname)
config.server.enhanceMiddleware = (metro) => (req, res, next) =>
  req.url.startsWith('/api/v1/') ? askBackend(req, res) : metro(req, res, next)

module.exports = config
