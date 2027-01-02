// Who may do what, and the words around it. The server and both apps ask here, so they always agree.
import { label } from './model.js'

/** There is one super admin. Everybody else has an ordinary account, or several, and looks after nobody. */
const superAdmin = 'Super admin'
export const isSuper = (me) => me.role === superAdmin
/**
 * The account of the super admin, with no money in it. It opens the super admin page, and the server refuses it everything
 * about money. A super admin from before version 3 still has a ledger, until they give their money an account of its own.
 */
export const isControl = (me, ledger) => isSuper(me) && !ledger
export const leads = (me, person) => isSuper(me) && !isSuper(person)

/** A deleted account can be brought back for this many days. */
export const keptFor = 30
/** Colours for the initials of new people, one after another. */
export const tints = ['n2', 'n3', 'n4', 'dining', 'car', 'fruit', 'veg', 'n1']

export const initials = (name) =>
  name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join('') || '?'
export const firstName = (name) => name.trim().split(/\s+/)[0] || ''
export const validEmail = (email) => /^\S+@\S+\.\S+$/.test(email.trim())

/** Another address that arrives in the same inbox, for the big services that allow it. */
export function aliasOf(email, word) {
  const [, name, place] = /^([^@+]+)(?:\+[^@]*)?@(gmail\.com|googlemail\.com|outlook\.com|hotmail\.com|proton\.me)$/i.exec(email.trim()) ?? []
  return name ? `${name}+${word}@${place}`.toLowerCase() : ''
}

/** An Indian mobile number as ten digits, however it was typed. Anything else gives nothing. */
export function mobile(text) {
  const digits = String(text ?? '').replace(/[\s()-]/g, '').replace(/^(?:\+?91|0)(?=\d{10}$)/, '')
  return /^[6-9]\d{9}$/.test(digits) ? digits : ''
}
/** "r•••@example.com", for a page where somebody has only typed the password so far. */
export const hiddenEmail = (email) => email.replace(/^(.)[^@]*/, '$1•••')
export const showMobile = (phone) => mobile(phone).replace(/^(\d{5})(\d{5})$/, '+91 $1 $2') || phone || ''

/** What is wrong with the details of a person, or nothing. `password` is only there when it was typed. */
export function personProblem({ name, email, phone }, others, password) {
  const address = email.trim().toLowerCase()
  const same = others.find((person) => person.email.toLowerCase() === address)
  if (!name.trim()) return 'Enter their name.'
  if (!validEmail(email)) return 'Enter an email like name@example.com.'
  if (same?.erasedOn) return `${same.name}’s deleted account has that email. Restore or erase it first.`
  if (same) {
    const alias = aliasOf(email, 'two')
    return 'Someone already uses that email.' + (alias ? ` For another account, ${alias} works too.` : '')
  }
  if (phone.trim() && !mobile(phone)) return 'Enter a mobile number with ten digits.'
  if (typeof password === 'string' && password.length < 8) return 'Use a password of at least eight characters.'
  return ''
}
/** How many of the others can sign in, in words. */
export function accessText(people) {
  if (!people.length) return 'Nobody else has an account yet'
  const count = (kind) => people.filter(({ stopped }) => stopped?.kind === kind).length
  const others = ['suspended', 'locked'].filter(count).map((kind) => `${count(kind)} ${kind}`)
  return [`${people.filter(({ on }) => on).length} can sign in`, ...others].join(', ')
}
/** Those who wrote that their suspension should be lifted, and wait for an answer. */
export const asking = (people) => people.filter(({ stopped }) => stopped?.review)
/** What to send to someone who was given a password. */
export const givenText = (person, password) =>
  `MoneyManager\nEmail: ${person.email}\nPassword: ${password}\nYou choose your own password when you sign in.`

/** In short, how somebody is kept out. What the two kinds mean is in stopped.js. */
export const stoppedTitle = ({ kind, until }) =>
  kind === 'locked' ? 'Locked' : 'Suspended' + (until ? ' until ' + label(until, { day: 'numeric', month: 'long' }) : '')
/** The one thing to know about somebody, below their name. */
export function personStatus({ stopped, invited, moving, temporary, oldApp, email }) {
  if (stopped) return stopped.review ? 'Asks for a review' : stoppedTitle(stopped)
  if (invited) return 'Has not signed in yet'
  if (moving) return 'New address waits for a yes'
  if (temporary) return 'Has to choose a password'
  return oldApp ? 'Has version 1 of the app' : email
}

/** What the super admin should know before codes at sign-in are switched on for everybody, or nothing. */
export const personHint = (person) =>
  person.invited || !person.on
    ? ''
    : person.oldApp
      ? 'Still has version 1 of the app. It cannot ask for a code, so the new version is needed before the next sign-in.'
      : person.verified === false
        ? `${person.email} is not confirmed yet. ${firstName(person.name)} does that in Profile.`
        : ''

/**
 * What the super admin did with an account, by the name the server keeps it under. What its owner did is in `byOwner` below.
 * Some have a second line, which the server wrote when it happened.
 */
export const historyWords = {
  create: 'Account created',
  details: 'Details changed',
  email: 'Email changed',
  address: 'New email address entered',
  'address-back': 'New email address taken back',
  'address-yes': 'Said yes to the new address',
  'address-no': 'Said no to the new address',
  rule: 'Switch or limit changed',
  suspend: 'Suspended',
  lift: 'Suspension lifted',
  lock: 'Locked',
  unlock: 'Unlocked',
  'unlock-own': 'Unlocked with a new password',
  review: 'Asked for a review',
  reset: 'New password given',
  devices: 'Signed out everywhere',
  remove: 'Account deleted',
  restore: 'Account restored',
  erase: 'Erased for good',
  left: 'Deleted their own account',
  super: 'Super admin handed over',
  apart: 'Moved out of the super admin account',
  // Kept from before there was a super admin, and from before accounts could be suspended.
  'access-on': 'Sign-in switched on',
  'access-off': 'Sign-in switched off',
  invite: 'Account created',
  role: 'Role changed',
  access: 'Sign-in changed',
  invitations: 'New invitation',
  recovery: 'Password link sent',
}
export const historyIcons = {
  create: 'userPlus',
  details: 'edit',
  email: 'mail',
  address: 'mail',
  'address-back': 'repeat',
  'address-yes': 'check',
  'address-no': 'close',
  rule: 'sliders',
  suspend: 'pause',
  lift: 'check',
  lock: 'lock',
  unlock: 'check',
  'unlock-own': 'check',
  review: 'mail',
  'access-on': 'check',
  'access-off': 'lock',
  reset: 'key',
  devices: 'signout',
  remove: 'trash',
  restore: 'repeat',
  erase: 'trash',
  left: 'trash',
  super: 'shield',
  apart: 'user',
}
/** Things that the owner of an account did, and nobody else. */
export const byOwner = ['left', 'address-yes', 'address-no', 'unlock-own', 'review']
