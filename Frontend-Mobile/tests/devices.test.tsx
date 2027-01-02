import './setup'
import { screen } from 'expo-router/testing-library'
import { clock, fresh } from '@/domain/model.js'
import { migrateLedger } from '@/domain/storage.js'
import type { Device } from '@/domain/devices.js'
import { deviceSafe } from '@/lib/secret'
import { account } from '@/state/account'
import { open, pause, tap, type } from './phone'

// Where somebody is signed in, from the phone's side. The server's own rules are tested there.
jest.mock('expo-device', () => ({ brand: 'google', modelName: 'Pixel 8' }))

const key = (letter: string) => letter.repeat(43)
const me = { id: 'u1', name: 'Asha Rao', email: 'asha@example.com', phone: '', role: 'Member', revision: 1 }
const pixel: Device = {
  ...{ id: 'd1', name: 'Google Pixel 8', channel: 'native', app: '2.0.0 (12)' },
  ...{ first: '2026-12-01T09:00', seen: '2026-12-27T21:00', current: true },
}
const laptop: Device = {
  ...{ id: 'd2', name: 'Chrome on Windows', channel: 'web' },
  ...{ first: '2026-12-20T09:00', seen: '2026-12-27T18:10', current: false },
}
const lost: Device = {
  ...pixel,
  id: 'd3',
  name: 'Samsung SM-M146B',
  app: undefined,
  seen: '2026-12-12T09:00',
  current: false,
}

let list: Device[]
let sent: { path: string; method: string; body: any }[]
let gone: Set<string>
let revoked: boolean
beforeEach(() => {
  list = [pixel, laptop, lost]
  sent = []
  gone = new Set()
  revoked = false
  deviceSafe.remove()
  globalThis.fetch = jest.fn(async (address: string, { method = 'GET', body }: any) => {
    const path = address.replace('https://money.test/api/v1', '')
    if (method !== 'GET') sent.push({ path, method, body: body && JSON.parse(body) })
    const reply = (data: object, status = 200) => ({ ok: status < 300, status, json: async () => data })
    const fail = (status: number, code: string, message: string) => reply({ error: { code, message } }, status)
    const done = (data: unknown) => reply({ data, meta: { asOf: clock(), revision: 1, mark: 'l.1' } })
    if (path === '/auth/sessions') return done({ me, token: 'secret', device: key('n') })
    if (revoked) return fail(401, 'AUTH_REQUIRED', 'Please sign in again.')
    if (path === '/auth/devices' && method === 'GET') return done({ devices: list })
    if (path.startsWith('/auth/devices/')) {
      const id = path.split('/').at(-1)!
      return gone.has(id) ? fail(404, 'NOT_FOUND', 'That device is not in your list.') : done({ ok: true })
    }
    if (path === '/auth/devices') return done({ ok: true })
    if (path.startsWith('/bootstrap'))
      return done({ me, preferences: {}, ledger: { ...migrateLedger(fresh('2026-12-27')), enabled: false } })
    return fail(404, 'NO', 'Not here.')
  }) as any
})
afterEach(() => account.signOut())

const says = (text: string | RegExp) => expect(screen.queryAllByText(text).length).toBeGreaterThan(0)
const saysNot = (text: string | RegExp) => expect(screen.queryAllByText(text)).toHaveLength(0)
async function signIn() {
  await open('/profile')
  await type('Email', me.email)
  await type('Password', 'right')
  await tap('Sign in')
  await pause(2500)
}
const deleted = () => sent.filter(({ method }) => method === 'DELETE').map(({ path }) => path)

test('the phone says which one it is, and brings its key along the next time', async () => {
  await signIn()
  expect(sent[0].body.device).toEqual({ name: 'Google Pixel 8' })
  // One for each account, so nothing tells the server that two of them are on the same phone.
  expect(JSON.parse(deviceSafe.read()!)).toEqual({ [me.email]: key('n') })
  account.signOut()
  await pause()
  sent = []
  await account.signIn(me.email, 'right')
  expect(sent[0].body.device).toEqual({ name: 'Google Pixel 8', key: key('n') })
})

test('a lost phone is signed out after one more question', async () => {
  await signIn()
  await tap(/^Your devices/)
  says('Version 2.0.0, this phone, in use now')
  says('Last used today around 6 pm')
  says('Version 1, last used 12 Dec')
  // This phone has its own button for that in Profile, which looks after what was not sent yet.
  expect(screen.queryAllByLabelText('Sign out Google Pixel 8')).toHaveLength(0)
  await tap('Sign out Samsung SM-M146B')
  await tap('Keep it')
  expect(deleted()).toEqual([])
  await tap('Sign out Samsung SM-M146B')
  says('Sign out Samsung SM-M146B? It needs your password to come back.')
  await tap('Yes, sign out')
  expect(deleted()).toEqual(['/auth/devices/d3'])
  saysNot('Version 1, last used 12 Dec')
  says('Chrome on Windows')
})

test('one that is already gone counts as signed out, and all others go at once', async () => {
  gone.add('d3')
  await signIn()
  await tap(/^Your devices/)
  await tap('Sign out all others')
  says('Sign out all 2 others? Each needs your password to come back.')
  await tap('Keep it')
  await tap('Sign out Samsung SM-M146B')
  await tap('Yes, sign out')
  saysNot('That device is not in your list.')
  saysNot('Samsung SM-M146B')
  // With one left, its own button is enough.
  saysNot('Sign out all others')
})

test('a browser that is only remembered can be forgotten', async () => {
  list = [pixel, { ...laptop, knownUntil: '2027-01-26' }]
  await signIn()
  await tap(/^Your devices/)
  says('Signed out. Needs no code until 26 Jan')
  await tap('Forget Chrome on Windows')
  says('Forget Chrome on Windows? It needs a code by email the next time.')
  await tap('Yes, forget it')
  expect(deleted()).toEqual(['/auth/devices/d2'])
  saysNot('Chrome on Windows')
})

test('all others at once', async () => {
  await signIn()
  await tap(/^Your devices/)
  await tap('Sign out all others')
  await tap('Yes, sign out')
  expect(deleted()).toEqual(['/auth/devices'])
  says('Google Pixel 8')
  saysNot('Chrome on Windows')
})

test('a phone that was signed out from elsewhere clears its copy of the entries', async () => {
  await signIn()
  expect(account.get().db).toBeTruthy()
  expect(localStorage.getItem('moneymanager:salary:1:account:u1') ?? account.get().db).toBeTruthy()
  account.flush()
  expect(localStorage.getItem('moneymanager:salary:1:account:u1')).toBeTruthy()
  revoked = true
  await account.sync(true)
  await pause()
  expect(account.get().me).toBeNull()
  expect(localStorage.getItem('moneymanager:salary:1:account:u1')).toBeNull()
  says('Welcome back')
})
