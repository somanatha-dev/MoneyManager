// What the server can do right now, for the page Health of the super admin page. It says nothing about anybody.
const { clock } = require('../../../Frontend/src/domain/model.js')
const { offline } = require('../ai/groq')
const { hintFor } = require('../ai/settings')

const started = clock().slice(0, 16)

async function running({
  version = 'local',
  email = () => 'off',
  codes,
  codesFor = 'off',
  ai = offline,
  release,
}) {
  const { ready, reason } = await ai.ready()
  const hint = ready ? undefined : hintFor(reason)
  const { version: app, build } = release?.latest ?? {}
  return {
    /** The commit it was built from. */
    version,
    started,
    /** Whether emails leave: "ok", "off", "failing", or "checking" for a moment after the start. */
    email: email(),
    /** How a code for a forgotten password travels, or nothing. */
    codes: codes?.by ?? '',
    /** Who needs a code to sign in, as LOGIN_CODES says. */
    codesFor,
    ai: { ready, reason, ...(hint ? { hint } : {}) },
    /** The newest app for phones, as APP_LATEST says. */
    app: app ? `${app} (${build})` : '',
  }
}

module.exports = { running }
