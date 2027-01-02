// The super admin page, which opens for the super admin instead of money. Both apps say the same here.
import { label, twelve } from './model.js'
import { validEmail } from './people.js'
import { isTight, newReports } from './reports.js'

export const controlName = 'Super admin'
/** Its pages, with their icons. */
export const controlPages = [
  ['Overview', 'bars'],
  ['People', 'people'],
  ['Controls', 'sliders'],
  ['Health', 'activity'],
  ['You', 'shield'],
]

/** Stands where others have their entries. */
export const controlNote =
  'There is no money in this account. For your own, switch to your own account or create one under People.'

// ---- Health

const emails = {
  ok: ['Can be sent', 'good'],
  off: ['Not set up, so nobody can get a code for a forgotten password', 'warn'],
  failing: ['None can be sent right now. The log of the server says why', 'warn'],
  checking: ['Looking whether they can be sent', ''],
}
const signIn = {
  off: 'Nobody needs one',
  super: 'Only you need one',
  admins: 'Only you need one',
  everyone: 'Everybody needs one on a new device',
}
const resting = {
  auth: 'Groq did not take the key. It is tried again within an hour',
  plan: 'Stopped by itself, because the account at Groq is no longer a free one',
}
const moment = (at) => label(at.slice(0, 10), { day: 'numeric', month: 'long' }) + ', ' + twelve(at.slice(11, 16))

/** What the server can do right now, one line for each part. `tone` is "good", "warn" or nothing. */
export function healthRows({ version, started, email, codesFor, ai, app }) {
  // A newer server may say something that this app has no words for.
  const [emailText, emailTone] = emails[email] ?? emails.checking
  return [
    { icon: 'mail', name: 'Emails', text: emailText, tone: emailTone },
    { icon: 'key', name: 'Codes to sign in', text: signIn[codesFor] ?? signIn.off, tone: '' },
    {
      icon: 'spark',
      name: 'AI',
      text: ai.ready ? 'Answers those who switched it on' : (ai.hint ?? resting[ai.reason] ?? 'Rests for a while'),
      tone: ai.ready ? 'good' : '',
    },
    {
      icon: 'phone',
      name: 'Phone app',
      text: app ? app + ' is the newest' : 'Nobody is told about a new one',
      tone: '',
    },
    { icon: 'laptop', name: 'Server', text: `${version.slice(0, 7)}, running since ${moment(started)}`, tone: '' },
  ]
}
/** The one thing to know, above everything else on the page. */
export function healthTitle({ list, space, server }) {
  if (!list) return ''
  const fresh = newReports(list)
  if (space && isTight(space)) return 'The database fills up'
  if (server && ['off', 'failing'].includes(server.email)) return 'No emails can be sent'
  if (fresh) return fresh === 1 ? '1 new error report' : fresh + ' new error reports'
  return 'Everything works'
}

// ---- For a super admin from before version 3, whose money is in the same account

export const apartTitle = 'Give your money its own account'
export const apartText =
  'Your money is still inside the super admin account. With an account of its own, both are here as circles and you switch with one tap.'
export const apartAction = 'Create my account'
/** What the sheet says. `email` is the address of the super admin. */
export const apartNote = (email) =>
  `All your entries move with you, and you stay signed in. The super admin keeps ${email} and its password.`
/** What is wrong with the details of the new account, or nothing. */
export function apartProblem({ name, email, password }, me) {
  if (!name.trim()) return 'Enter your name.'
  if (!validEmail(email)) return 'Enter an email like name@example.com.'
  if (email.trim().toLowerCase() === me.email) return 'The super admin keeps this address. Use another one.'
  if (password.length < 8) return 'Use a password of at least eight characters.'
  return ''
}
