// Everything the server sends to people: links by email, and codes by text message or email.
const { showMobile } = require('../../../Frontend/src/domain/people.js')

const codeText = (code) =>
  `${code} is your MoneyManager code. It works for 10 minutes. Do not share it with anyone.`

/** https://docs.fast2sms.com, "Quick SMS". It is paid in advance, so it can never cost more than what was loaded. */
async function fast2sms(key, transport, to, code) {
  const query = new URLSearchParams({ route: 'q', message: codeText(code), numbers: to })
  const response = await transport('https://www.fast2sms.com/dev/bulkV2?' + query, {
    headers: { authorization: key },
    signal: AbortSignal.timeout(15000),
  })
  const answer = await response.json().catch(() => null)
  if (!response.ok || answer?.return !== true)
    throw Error('Fast2SMS: ' + String([answer?.message].flat()[0] ?? response.status).slice(0, 200))
}

/** Why text messages cannot be sent with these settings, or nothing. */
function smsProblem({ SMS_PROVIDER: provider, FAST2SMS_API_KEY: key, NODE_ENV }) {
  if (!provider) return ''
  if (!['fast2sms', 'window'].includes(provider)) return 'SMS_PROVIDER can only be "fast2sms" or "window".'
  if (provider === 'fast2sms' && !key) return 'SMS_PROVIDER is "fast2sms", but FAST2SMS_API_KEY is empty.'
  if (provider === 'window' && NODE_ENV === 'production')
    return 'SMS_PROVIDER "window" is only for trying things out.'
  return ''
}

/**
 * What the settings allow. Without a way to send codes, `codes` is missing and the app says so. Settings that are not
 * finished never keep the server from starting: `warning` says what is wrong with them.
 */
function createMessages(env, { transport = fetch, mailer, print = console.log } = {}) {
  const { SMTP_URL, MAIL_FROM: from, FAST2SMS_API_KEY: key } = env
  const warning = smsProblem(env)
  const provider = warning ? '' : env.SMS_PROVIDER
  const mail = SMTP_URL && from ? (mailer ?? require('nodemailer').createTransport(SMTP_URL)) : null
  const email = (to, subject, text) => mail.sendMail({ to, from, subject, text })
  const deliver =
    mail &&
    ((to, link) =>
      email(
        to,
        'Verify your MoneyManager address',
        `Use this private link within 20 minutes to continue.\n${link}\nIgnore this if you did not request it.`
      ))
  let codes
  if (provider === 'fast2sms')
    codes = {
      by: 'mobile',
      how: 'by text message',
      send: (to, code) => fast2sms(key, transport, to, code),
    }
  else if (provider === 'window')
    codes = {
      by: 'mobile',
      how: 'shown in this window, only for trying it out',
      send: async (to, code) => print(`Code for the number ending in ${showMobile(to).slice(-4)}: ${code}`),
    }
  else if (mail)
    codes = {
      by: 'email',
      how: 'by email',
      send: (to, code) => email(to, 'Your MoneyManager code', codeText(code)),
    }
  return { deliver, codes, warning }
}
module.exports = { createMessages }
