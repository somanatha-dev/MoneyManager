const fs = require('node:fs')
const path = require('node:path')
const { connect } = require('./src/db')
const { address } = require('./src/db/address')
const { keepClean } = require('./src/db/cleaner')
const { problem } = require('./src/db/problem')
const { clock } = require('../Frontend/src/domain/model.js')
const { createApp } = require('./src/app')
const { createGroq } = require('./src/ai/groq')
const { createMessages } = require('./src/services/messages')
const { watch } = require('./src/services/email')
const { keepCounting } = require('./src/services/counting')
const { readRelease } = require('./src/services/release')
const { readLoginCodes } = require('./src/services/signin')
const { keepTelling } = require('./src/services/watch')
require('dotenv').config({ path: path.join(__dirname, '.env'), quiet: true })
function config() {
  const port = Number(process.env.PORT || 4080)
  const production = process.env.NODE_ENV === 'production'
  const apiOrigin = 'http://127.0.0.1:' + port
  const origin = new URL(process.env.PUBLIC_APP_URL || 'http://127.0.0.1:5173').origin
  const devOrigins = production || process.env.PUBLIC_APP_URL ? [] : [apiOrigin, 'http://localhost:5173']
  if (production && (!process.env.MONGODB_URI || !origin.startsWith('https:')))
    throw problem('Set MONGODB_URI and PUBLIC_APP_URL for production.')
  const old = process.env.OLD_APP_URL?.trim()
  if (old && !URL.canParse(old))
    throw problem('OLD_APP_URL has to be an address, such as https://old.example.com.')
  const proxies = process.env.TRUST_PROXY?.trim() || (production ? '1' : '')
  if (!/^\d?$/.test(proxies)) throw problem('TRUST_PROXY is the number of proxies in front of this server.')
  return {
    port,
    production,
    origin,
    // Where the website was before it moved. See DEPLOY.md, An address of your own.
    oldOrigin: old && new URL(old).origin,
    devOrigins,
    // On a host, requests come in from outside. Here, nobody else on the network can reach the server.
    host: process.env.HOST?.trim() || (production ? '0.0.0.0' : '127.0.0.1'),
    trustProxy: proxies ? Number(proxies) : 'loopback',
    // Render says which commit it has built.
    version: process.env.RENDER_GIT_COMMIT || undefined,
    uri: address(),
  }
}
async function main() {
  const settings = config()
  const store = await connect(settings.uri)
  const stopCleaning = keepClean(store)
  Object.assign(settings, createMessages(process.env, { store }))
  const emails = settings.check && watch(settings.check)
  settings.email = emails ? emails.state : () => (settings.deliver ? 'ok' : 'off')
  const signIn = readLoginCodes(process.env, settings)
  settings.needsCode = signIn.needsCode
  settings.codesFor = signIn.warning ? 'off' : signIn.chosen
  const stopTelling = keepTelling(store, settings)
  const stopCounting = keepCounting(store, clock)
  const { release, warning } = readRelease(process.env)
  settings.release = release
  // The only place that gives the assistant a way out. Starting the server sends nothing.
  settings.ai = createGroq({
    env: process.env,
    store,
    transport: fetch,
    log: ({ task, model, ms, tokens, problem }) =>
      console.log(`AI ${task}, ${model}: ${problem || 'ok'}, ${ms} ms, ${tokens ?? 'unknown'} tokens`),
  })
  const server = createApp(store, settings).listen(settings.port, settings.host, () => {
    console.log('MoneyManager is listening on http://' + settings.host + ':' + settings.port)
    // The built website is right here. Without it, the one from `npm run dev` is used.
    const here = fs.existsSync(path.join(__dirname, '../Frontend/dist')) && settings.devOrigins[0]
    console.log('Open ' + (here || settings.origin) + ' in your browser')
    console.log('Codes for forgotten passwords: ' + (settings.codes?.how ?? 'not set up'))
    if (settings.warning)
      console.log('  ' + settings.warning + ' See Backend/README.md, Forgotten passwords.')
    console.log('Codes at sign-in: ' + (signIn.warning || signIn.chosen))
    if (warning) console.log('The phone app: ' + warning + ' See DEPLOY.md, A new version of the app.')
  })
  // Longer than a proxy keeps a connection open. Otherwise it sometimes uses one that has just been closed.
  server.keepAliveTimeout = 65000
  server.headersTimeout = 66000
  const stop = () => {
    // A request that never ends must not keep an old version running.
    setTimeout(() => process.exit(1), 10000).unref()
    server.close(async () => {
      stopCleaning()
      stopTelling()
      emails?.stop()
      await stopCounting()
      await store.db.close()
    })
  }
  process.once('SIGINT', stop)
  process.once('SIGTERM', stop)
  server.on('error', async (err) => {
    console.error('Server unavailable', err.code)
    await store.db.close()
    process.exitCode = 1
  })
}
if (require.main === module)
  main().catch((e) => {
    process.exitCode = 1
    if (e.public) return console.error(e.message)
    console.error(
      'Startup failed. Check MONGODB_URI, and that Atlas allows the network address of this server.',
      e.name,
      e.code || ''
    )
  })
module.exports = { config }
