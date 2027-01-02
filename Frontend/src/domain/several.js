// Several accounts on one device, as circles to choose from. Each is a real account with its own email and password. Both
// apps remember the same about them and use the same words.
import { aliasOf, initials, isSuper, tints } from './people.js'

/** More would only be more to look through. */
export const mostAccounts = 5

/** What a device remembers: enough for the circle, and the address for signing in again. Never an amount. */
const cardOf = ({ id, name, email, role }, tint) => ({ id, name, email, role, tint })
const ownPlace = ({ id }) => (parseInt(id.slice(-2), 16) || 0) % tints.length
/** The colour that the server gives this account as well, or the next one that no other account here has. */
function freeTint(list, me) {
  const from = ownPlace(me)
  const order = [...tints.slice(from), ...tints.slice(0, from)]
  return order.find((tint) => !list.some((item) => item.tint === tint)) ?? tints[from]
}
export const isList = (value) => Array.isArray(value) && value.every((item) => typeof item?.id === 'string' && typeof item.name === 'string')
/** The list with this account in it. One that is there already keeps its place. */
export function withAccount(list, me) {
  const now = list.find(({ id }) => id === me.id)
  const card = cardOf(me, now?.tint ?? freeTint(list, me))
  return now ? list.map((item) => (item === now ? card : item)) : [...list, card]
}
export const withoutAccount = (list, id) => list.filter((item) => item.id !== id)
/** Signed out from somewhere else, or after a long time. It stays in the list and asks for its password. */
export const signedOutOf = (list, id) => list.map((item) => (item.id === id ? { ...item, out: true } : item))

const colours = {
  ...{ n1: '#7c4dcc', n2: '#128a85', n3: '#a86a00', n4: '#b53596' },
  ...{ dining: '#c2570a', car: '#2f6fd0', fruit: '#c93a66', veg: '#1f8a61' },
}
/** The letter and the colour in a circle. The colour is the same in both themes, so that people find theirs at a glance. */
export const letterOf = ({ name }) => initials(name).charAt(0)
export const colourOf = (item) => (isSuper(item) ? '#4a5a75' : colours[item.tint ?? tints[ownPlace(item)]])
/** The same for the account that is open, which the list knows better. */
export const colourIn = (list, me) => colourOf(list.find(({ id }) => id === me.id) ?? me)
/** One small line under the name, or nothing. */
export const lineOf = (item) => (item.out ? 'Enter password' : isSuper(item) ? 'Super admin' : '')

export const pickTitle = 'Choose an account'
export const switchTitle = 'Switch account'
/** Above the circles in Profile. */
export const circlesTitle = (list) => (list.length > 1 ? switchTitle : 'Accounts')
export const addTitle = 'Add account'
/** Under a small circle there is no room for more. */
export const addShort = 'Add'
export const addText = 'Sign in with its email and password. The others stay signed in.'
export const addHelp = 'No email and password for another account yet? Ask the person who gave you this one.'

/** Under the field for the address of another account, because each needs its own. */
export function aliasHint(email, word) {
  const alias = aliasOf(email, word)
  return alias ? `${alias} works too. Its emails arrive in the same inbox.` : 'Each account needs an email address of its own.'
}
