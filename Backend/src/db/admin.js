const { config } = require('../../server')
const { connect } = require('./index')
const { bootstrap } = require('../services/identity')
async function main() {
  const settings = config(),
    s = await connect(settings.uri)
  try {
    const token = await bootstrap(s)
    const link = settings.origin + '/account/setup#' + token
    if (process.argv.includes('--file')) {
      const { dir } = require('./local')
      const fs = require('node:fs')
      const path = require('node:path')
      fs.mkdirSync(dir, { mode: 0o700, recursive: true })
      const location = path.join(dir, 'first-admin.html')
      fs.writeFileSync(
        location,
        '<!doctype html><meta charset="utf-8"><meta name="referrer" content="no-referrer">' +
          '<title>MoneyManager setup</title><main style="font:18px system-ui;margin:10%">' +
          '<h1>MoneyManager</h1><a rel="noreferrer" href="' +
          link +
          '">Create your admin account</a>' +
          '<p>This private link expires in 20 minutes. Keep this file private and delete it after use.</p></main>',
        { mode: 0o600 }
      )
      console.log('Private setup file valid for 20 minutes:', location)
    } else {
      console.log('Open this private, one-time setup link within 20 minutes.\n' + link)
    }
  } finally {
    await s.db.close()
  }
}
main().catch((err) => {
  console.error(
    err.public ? err.message : 'Cannot issue a first-admin enrollment link. Check local database settings.'
  )
  process.exitCode = 1
})
