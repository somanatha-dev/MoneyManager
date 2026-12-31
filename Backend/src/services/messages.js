// Everything the server says to people outside the app: codes for a forgotten password, and links that confirm an address.
const { label } = require('../../../Frontend/src/domain/model.js')
const { hiddenEmail, showMobile } = require('../../../Frontend/src/domain/people.js')
const { createMailer } = require('./email')

const codeText = (code) =>
  `${code} is your MoneyManager code. It works for 10 minutes. Do not share it with anyone.`
/** Without a link, so that nobody gets used to clicking on one next to a code. */
const codeEmail = (code) => `Your MoneyManager code is

    ${code}

It works for 10 minutes. Type it only into MoneyManager. We never ask for it by phone or message.

If you did not ask for a code, you can ignore this email. Your password stays as it is.
`
/** `where` is "Chrome on Windows" or "a phone", never words from outside. */
const signInEmail = (code, where) => `Your MoneyManager code is

    ${code}

It works for 10 minutes. Type it only where you are signing in now. We never ask for it by phone or message.

Somebody has just entered your password on ${where}. If that was not you, do not give this code to anybody, and choose a
new password with "Forgot your password?" on the sign-in page.
`
const leavingEmail = (code, where) => `Your MoneyManager code is

    ${code}

It works for 10 minutes, and it deletes your account. We never ask for it by phone or message.

Somebody who knows your password wants to delete your MoneyManager account on ${where}. If that was not you, do not give
this code to anybody, and choose a new password.
`
/** Goes out when somebody has deleted their own account. `day` is the last one on which it is still there. */
const goodbyeEmail = (day) => `Your MoneyManager account is closed, and you are signed out everywhere.

It will be erased for good on ${label(day, { day: 'numeric', month: 'long', year: 'numeric' })}, with every entry in it. Until then the person who runs MoneyManager can bring it back.

If this was not you, tell that person before then, and choose a new password when the account is back.
`
/**
 * Goes to the address that is in the account now, when the super admin has entered another one. Emails pass through other
 * companies, so the new one is not written out.
 */
const addressEmail = ({
  email,
  from,
}) => `The person who runs MoneyManager has entered another email address for your account: ${hiddenEmail(email)}

If nobody uses your account until ${label(from.slice(0, 10), { day: 'numeric', month: 'long', year: 'numeric' })}, you sign in with that address from then on, and codes for a new password go there.

If you asked for this, there is nothing to do.

If not, open MoneyManager and say no. It asks you on every device where you are signed in. You can also choose a new password with "Forgot your password?" on the sign-in page. The code for that still comes to this address, and it stops the change.
`
const linkEmail = (
  link
) => `This confirms that MoneyManager may use this address. Open the link within 20 minutes:

${link}

Afterwards a code can go here if you ever forget your password.

If you did not ask for this, you can ignore this email. Nothing happens then.
`

/** Only that there is something to read, never about whom. Emails pass through other companies. */
const noticeEmail = ({ fresh, full }, origin) =>
  [
    fresh &&
      `Something went wrong in MoneyManager. ${fresh === 1 ? 'There is a new report' : `There are ${fresh} new reports`} for you.`,
    full &&
      `The free database is ${full} % full. When it is full, nobody can save anything any more. DEPLOY.md says what to do, under "When the database fills up".`,
    `Open ${origin}/#Profile and look under Error reports.`,
  ]
    .filter(Boolean)
    .join('\n\n') + '\n'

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
function createMessages(env, { transport = fetch, smtp, store, print = console.log } = {}) {
  const { FAST2SMS_API_KEY: key } = env
  const { send: email, check, warning: mailWarning } = createMailer(env, { transport, smtp, store })
  const smsWarning = email ? '' : smsProblem(env)
  const provider = smsWarning ? '' : env.SMS_PROVIDER
  const deliver =
    email &&
    ((to, link) =>
      email({ kind: 'link', to, subject: 'Confirm your email for MoneyManager', text: linkEmail(link) }))
  /** For signing in on a new device, see services/signin.js. */
  const signInCode =
    email &&
    ((to, code, where) =>
      email({ kind: 'code', to, subject: 'Your code to sign in', text: signInEmail(code, where) }))
  /** For somebody who deletes their own account, see services/leaving.js. */
  const leavingCode =
    email &&
    ((to, code, where) =>
      email({
        kind: 'code',
        to,
        subject: 'Your code to delete your account',
        text: leavingEmail(code, where),
      }))
  const goodbye =
    email &&
    ((to, day) =>
      email({ kind: 'notice', to, subject: 'Your MoneyManager account is closed', text: goodbyeEmail(day) }))
  /** For somebody who shall get another address, see services/moving.js. */
  const addressNotice =
    email &&
    ((to, moving) =>
      email({
        kind: 'notice',
        to,
        subject: 'A new address for your MoneyManager account',
        text: addressEmail(moving),
      }))
  /** For the super admin only, see services/watch.js. */
  const notify =
    email &&
    ((to, news, origin) =>
      email({ kind: 'notice', to, subject: 'MoneyManager needs a look', text: noticeEmail(news, origin) }))
  let codes
  // Email is free, so it comes first. Text messages cost money and are only used without it.
  if (email)
    codes = {
      by: 'email',
      how: 'by email',
      send: (to, code) =>
        email({ kind: 'code', to, subject: 'Your MoneyManager code', text: codeEmail(code) }),
    }
  else if (provider === 'fast2sms')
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
  return {
    addressNotice,
    deliver,
    goodbye,
    leavingCode,
    notify,
    signInCode,
    codes,
    check,
    warning: [mailWarning, smsWarning].filter(Boolean).join(' '),
  }
}
module.exports = { createMessages }
