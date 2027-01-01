// Several accounts on one device, as circles to choose from. Each is a real account with its own email and password. Both
// apps remember the same about them and use the same words.
import { initials, isSuper, tints } from './people.js'

/** More would only be more to look through. */
export const mostAccounts = 5

/** What a device remembers: enough for the circle, and the address for signing in again. Never an amount. */
const cardOf = ({ id, name, email, role }) => ({ id, name, email, role })
export const isList = (value) => Array.isArray(value) && value.every((item) => typeof item?.id === 'string' && typeof item.name === 'string')
/** The list with this account in it. One that is there already keeps its place. */
export function withAccount(list, me) {
  const card = cardOf(me)
  return list.some(({ id }) => id === card.id) ? list.map((item) => (item.id === card.id ? card : item)) : [...list, card]
}
export const withoutAccount = (list, id) => list.filter((item) => item.id !== id)
/** Signed out from somewhere else, or after a long time. It stays in the list and asks for its password. */
export const signedOutOf = (list, id) => list.map((item) => (item.id === id ? { ...item, out: true } : item))

/** The letter and the colour in a circle. The server gives the same colour to the same account. */
export const letterOf = ({ name }) => initials(name).charAt(0)
export const tintOf = ({ id }) => tints[(parseInt(id.slice(-2), 16) || 0) % tints.length]
/** One small line under the name, or nothing. */
export const lineOf = (item) => (item.out ? 'Enter password' : isSuper(item) ? 'Super admin' : '')

export const pickTitle = 'Choose an account'
export const switchTitle = 'Switch account'
/** Above the circles in Profile. */
export const circlesTitle = (list) => (list.length > 1 ? switchTitle : 'Accounts')
export const addTitle = 'Add account'
export const addText = 'Sign in with its email and password. The others stay signed in.'
export const addHelp = 'No email and password for another account yet? Ask the person who gave you this one.'

/** Another address that arrives in the same inbox, for the big services that allow it. */
export function aliasOf(email, word) {
  const [, name, place] = /^([^@+]+)(?:\+[^@]*)?@(gmail\.com|googlemail\.com|outlook\.com|hotmail\.com|proton\.me)$/i.exec(email.trim()) ?? []
  return name ? `${name}+${word}@${place}`.toLowerCase() : ''
}
/** Under the field for the address of another account, because each needs its own. */
export function aliasHint(email, word) {
  const alias = aliasOf(email, word)
  return alias ? `${alias} works too. Its emails arrive in the same inbox.` : 'Each account needs an email address of its own.'
}
