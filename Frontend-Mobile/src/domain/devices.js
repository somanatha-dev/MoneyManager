// Where somebody is signed in, the same in both apps.
import { label, pad, twelve } from './model.js'

/** `account` is from createAccount. Each action throws what went wrong. */
export const devicesOf = (account) => ({
  list: async () => (await account.call('/auth/devices')).data.devices,
  /** The device notices with its next request, and then clears its copy of the entries. */
  signOut: ({ id }) => account.call('/auth/devices/' + id, { method: 'DELETE' }),
  signOutOthers: () => account.call('/auth/devices', { method: 'DELETE' }),
})

export const deviceName = ({ name, channel }) => name || (channel === 'web' ? 'A browser' : 'A phone')
export const deviceIcon = ({ name, channel }) =>
  channel === 'native' || / on (?:Android|iPhone|iPad)$/.test(name) ? 'phone' : 'laptop'

/** What ends it. A browser that is only remembered has nothing to sign out of. */
export const endWords = ({ knownUntil }) =>
  knownUntil ? ['Forget', 'Yes, forget it', 'Forgetting it'] : ['Sign out', 'Yes, sign out', 'Signing out']
export const endQuestion = (device) =>
  device.knownUntil
    ? `Forget ${deviceName(device)}? It needs a code by email the next time.`
    : `Sign out ${deviceName(device)}? It needs your password to come back.`
export const endedText = (device) => deviceName(device) + (device.knownUntil ? ' is forgotten.' : ' is signed out.')

/** What is known about a device, in one line. `seen` is only kept to the hour, so it never sounds more exact. */
export function aboutDevice({ app, channel, current, seen, knownUntil }, today) {
  if (knownUntil) return `Signed out. Needs no code until ${label(knownUntil)}`
  const here = channel === 'web' ? 'this browser' : 'this phone'
  const version = channel === 'web' ? '' : app ? 'Version ' + app.split(' ')[0] : 'Version 1'
  const [day, time] = seen.split('T')
  const hour = Math.min(23, Math.round(Number(time.slice(0, 2)) + Number(time.slice(3)) / 60))
  const used = day === today ? 'today around ' + twelve(pad(hour) + ':00').replace(':00', '') : label(day)
  return [version, current ? here + ', in use now' : 'last used ' + used]
    .filter(Boolean)
    .join(', ')
    .replace(/^./, (letter) => letter.toUpperCase())
}
