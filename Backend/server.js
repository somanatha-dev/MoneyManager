const path = require('node:path')
const { connect } = require('./src/db')
const { keepClean } = require('./src/db/cleaner')
const { createApp } = require('./src/app')
require('dotenv').config({ path: path.join(__dirname, '.env'), quiet: true })
function config() {
  const port = Number(process.env.PORT || 4080)
  const production = process.env.NODE_ENV === 'production'
  const apiOrigin = 'http://127.0.0.1:' + port
  const origin = new URL(process.env.PUBLIC_APP_URL || 'http://127.0.0.1:5173').origin
  const devOrigins = production || process.env.PUBLIC_APP_URL ? [] : [apiOrigin, 'http://localhost:5173']
  if (production && (!process.env.MONGODB_URI || !origin.startsWith('https:')))
    throw Error('Set MONGODB_URI and PUBLIC_APP_URL for production.')
  let deliver
  if (process.env.SMTP_URL && process.env.MAIL_FROM) {
    const sender = require('nodemailer').createTransport(process.env.SMTP_URL)
    deliver = (to, purpose, link) =>
      sender.sendMail({
        to,
        from: process.env.MAIL_FROM,
        subject: purpose === 'verify' ? 'Verify your MoneyManager address' : 'MoneyManager password recovery',
        text:
          'Use this private link within 20 minutes to continue.\n' +
          link +
          '\nIgnore this if you did not request it.',
      })
  }
  return {
    port,
    origin,
    devOrigins,
    deliver,
    uri: process.env.MONGODB_URI || require('./src/db/local').uri(),
  }
}
async function main() {
  // Local development reuses the dedicated replica set across nodemon restarts.
  if (!process.env.MONGODB_URI && process.env.NODE_ENV !== 'production')
    await require('./src/db/local').local()
  const settings = config()
  const store = await connect(settings.uri)
  const stopCleaning = keepClean(store)
  const server = createApp(store, settings).listen(settings.port, '127.0.0.1', () => {
    console.log('MoneyManager API listening on http://127.0.0.1:' + settings.port)
    console.log('Open ' + settings.origin + ' in your browser')
  })
  const stop = () =>
    server.close(async () => {
      stopCleaning()
      await store.db.close()
    })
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
    console.error(
      'Startup failed. Check MONGODB_URI in Backend/.env, and that Atlas allows this network address.',
      e.name,
      e.code || ''
    )
    process.exitCode = 1
  })
module.exports = { config }
