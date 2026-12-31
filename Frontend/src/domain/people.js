// Who may do what, and the words around it. The server and both apps ask here, so they always agree.

/** From the most to the least. There is one super admin, whom nobody can change from inside the app. */
const roles = ['Super admin', 'Admin', 'Member']
const [superAdmin, , member] = roles
/** What only the super admin may do with another account. An admin may do the rest, with members. */
const reserved = ['role', 'email', 'address', 'keepAddress', 'remove', 'restore', 'erase', 'history']

export const isSuper = (me) => me.role === superAdmin
export const isAdmin = (me) => roles.includes(me.role) && me.role !== member
/** Everyone below. Admins do not see each other, or the super admin. */
export const leads = (me, person) => isAdmin(me) && roles.indexOf(me.role) < roles.indexOf(person.role)
export const can = (me, person, action) => leads(me, person) && (isSuper(me) || !reserved.includes(action))
/** The roles this person may give to others. */
export const rolesFor = (me) => (isSuper(me) ? [member, 'Admin'] : isAdmin(me) ? [member] : [])

export const roleNotes = {
  Member: 'Uses the app for their own money, and nothing else.',
  Admin: 'Can also create members and switch their sign-in on or off. Never sees their money.',
}
/** A deleted account can be brought back for this many days. */
export const keptFor = 30
/** Colours for the initials of new people, one after another. */
export const tints = ['n2', 'n3', 'n4', 'dining', 'car', 'fruit', 'veg', 'n1']

export const initials = (name) =>
  name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join('') || '?'
export const firstName = (name) => name.trim().split(/\s+/)[0] || ''
export const validEmail = (email) => /^\S+@\S+\.\S+$/.test(email.trim())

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
  if (same) return 'Someone already uses that email.'
  if (phone.trim() && !mobile(phone)) return 'Enter a mobile number with ten digits.'
  if (typeof password === 'string' && password.length < 8) return 'Use a password of at least eight characters.'
  return ''
}
/** How many of the others can sign in, in words. */
export function accessText(people) {
  const off = people.filter((person) => !person.on).length
  if (!people.length) return 'Nobody else has an account yet'
  return `${people.length - off} can sign in${off ? `, ${off} ${off === 1 ? 'is' : 'are'} switched off` : ''}`
}
/** What to send to someone who was given a password. */
export const givenText = (person, password) =>
  `MoneyManager\nEmail: ${person.email}\nPassword: ${password}\nYou choose your own password when you sign in.`

export const personStatus = (person) =>
  !person.on
    ? 'Sign-in is off'
    : person.invited
      ? 'Has not signed in yet'
      : person.moving
        ? 'New address waits for a yes'
        : person.temporary
          ? 'Has to choose a password'
          : person.oldApp
            ? 'Has version 1 of the app'
            : person.email

/** What an admin should know before codes at sign-in are switched on for everybody, or nothing. */
export const personHint = (person) =>
  person.invited || !person.on
    ? ''
    : person.oldApp
      ? 'Still has version 1 of the app. It cannot ask for a code, so the new version is needed before the next sign-in.'
      : person.verified === false
        ? `${person.email} is not confirmed yet. ${firstName(person.name)} does that in Profile.`
        : ''

/**
 * What an admin did to an account, by the name the server keeps it under. `left`, `address-yes` and `address-no` is what
 * its owner did.
 */
export const historyWords = {
  create: 'Account created',
  details: 'Details changed',
  email: 'Email changed',
  address: 'New email address entered',
  'address-back': 'New email address taken back',
  'address-yes': 'Said yes to the new address',
  'address-no': 'Said no to the new address',
  promote: 'Made an admin',
  demote: 'Made a member',
  'access-on': 'Sign-in switched on',
  'access-off': 'Sign-in switched off',
  reset: 'New password given',
  devices: 'Signed out everywhere',
  remove: 'Account deleted',
  restore: 'Account restored',
  erase: 'Erased for good',
  left: 'Deleted their own account',
  super: 'Super admin handed over',
  // Kept from before there was a super admin.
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
  promote: 'shield',
  demote: 'user',
  'access-on': 'check',
  'access-off': 'lock',
  reset: 'key',
  devices: 'signout',
  remove: 'trash',
  restore: 'repeat',
  erase: 'trash',
  left: 'trash',
  super: 'shield',
}
/** Things that the owner of an account did, and nobody else. */
export const byOwner = ['left', 'address-yes', 'address-no']
