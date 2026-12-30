import { network } from './setup'
import { act, screen } from 'expo-router/testing-library'
import { Linking } from 'react-native'
import { clock, fresh } from '@/domain/model.js'
import { migrateLedger } from '@/domain/storage.js'
import { account } from '@/state/account'
import { releases } from '@/state/release'
import { kept, open, pause, tap, type } from './phone'

jest.mock('@/lib/version', () => ({
  ...{ isOwn: false, build: 12, version: '2.0.0', fix: null },
  appHeader: 'android 2.0.0 (12)',
}))

// What people hear about new versions. The build of this app is 12.
const url = 'https://example.test/app'
const about = (build: number, minimum = 0) => ({
  ...{ latest: { version: '2.1.0', build }, minimum: { build: minimum } },
  ...{ url, notes: 'Faster reports.' },
})
const nothing = { latest: null, minimum: { build: 0 }, url: '', notes: '' }
const me = { id: 'u1', name: 'Asha Rao', email: 'asha@example.com', phone: '', role: 'Member', revision: 1 }
let release: unknown
let sent: { path: string; headers: Record<string, string> }[]
/** Nothing gets through. */
let offline: boolean
/** Only changes do not get through. */
let stuck: boolean
let tooOld: boolean
const openURL = jest.spyOn(Linking, 'openURL')

beforeEach(async () => {
  sent = []
  ;[release, offline, stuck, tooOld] = [nothing, false, false, false]
  openURL.mockReset().mockResolvedValue(undefined)
  globalThis.fetch = jest.fn(async (address: string, { headers }: any) => {
    const path = address.replace('https://money.test/api/v1', '')
    if (offline || (stuck && path === '/entries')) throw new TypeError('Network request failed')
    sent.push({ path, headers })
    const reply = (data: object, status = 200) => ({ ok: status < 300, status, json: async () => data })
    const done = (data: unknown) =>
      reply({ data, meta: { asOf: clock(), revision: 1 + sent.length, mark: 'l.' + sent.length } })
    if (path === '/app') return done(release)
    if (path === '/auth/sessions' && tooOld)
      return reply(
        { error: { code: 'UPDATE_APP', message: 'Install the new version of MoneyManager to sign in.' } },
        400
      )
    if (path === '/auth/sessions') return done({ me, token: 'secret' })
    if (path === '/entries') return done({ changes: account.get().waiting[0].news.changes })
    if (path.startsWith('/bootstrap?since=l')) return done({ me, preferences: {} })
    if (path.startsWith('/bootstrap'))
      return done({ me, preferences: {}, ledger: { ...migrateLedger(fresh('2026-12-27')), enabled: false } })
    return reply({ error: { code: 'NO', message: 'Not here.' } }, 404)
  }) as any
  // All tests are one phone, and it remembers the answer of the one before.
  await releases.ask(true)
  sent = []
})
afterEach(() => account.signOut())

const title = 'This version is too old'
const says = (text: string | RegExp) => expect(screen.queryAllByText(text).length).toBeGreaterThan(0)
const saysNot = (text: string | RegExp) => expect(screen.queryAllByText(text)).toHaveLength(0)
async function signIn() {
  await type('Email', me.email)
  await type('Password', 'right')
  await tap('Sign in')
  await pause(2500)
}
/** Back in the app after a day. */
async function nextDay(days = 1) {
  jest.setSystemTime(Date.now() + days * 86400_000 + 1000)
  network(true)
  await pause()
}
async function start(next: unknown = nothing) {
  await open('/')
  await signIn()
  release = next
  await act(() => releases.ask(true))
  await pause()
}

test('every request says which app it is, and nobody hears of a version they have', async () => {
  await start(about(12, 12))
  expect(sent.length).toBeGreaterThan(2)
  for (const { path, headers } of sent) expect([path, headers['X-App']]).toEqual([path, 'android 2.0.0 (12)'])
  saysNot(/is here$/)
  saysNot(title)
})

test('a newer version can be taken, or put away for a week', async () => {
  await start(about(13))
  says('Version 2.1.0 is here')
  says('Faster reports.')
  await tap('Get it')
  expect(openURL).toHaveBeenCalledWith(url)
  openURL.mockRejectedValue(new Error('No browser'))
  await tap('Get it')
  says(new RegExp('Type this address into your browser: ' + url))
  await tap('Later')
  saysNot('Version 2.1.0 is here')
  expect(kept('update')).toMatchObject({ build: 13 })
  await nextDay(3)
  saysNot('Version 2.1.0 is here')
  await nextDay(5)
  says('Version 2.1.0 is here')
  await tap('Later')
  // An even newer one is news again.
  release = about(14)
  await nextDay()
  says('Version 2.1.0 is here')
})

test('too old: what waits is sent first, and nobody is interrupted while they type', async () => {
  await start()
  stuck = true
  await tap('Add an entry')
  await tap('4')
  await tap('5')
  release = about(15, 13)
  await nextDay()
  expect(releases.get().needed).toBeTruthy()
  saysNot(title)
  await tap('Dining')
  await tap('Save')
  await pause(3000)
  // It has not arrived yet, so the app stays open.
  expect(account.get().waiting).toHaveLength(1)
  saysNot(title)
  stuck = false
  network(true)
  await pause(3000)
  expect(sent.filter(({ path }) => path === '/entries')).toHaveLength(1)
  expect(account.get().waiting).toHaveLength(0)
  says(title)
  await tap('Get version 2.1.0')
  expect(openURL).toHaveBeenCalledWith(url)
})

test('raising the oldest version shows the page, and lowering it takes it away', async () => {
  await start(about(15, 13))
  says(title)
  release = about(15, 12)
  network(true)
  await pause()
  saysNot(title)
  says('Version 2.1.0 is here')
})

test('without a connection nobody is locked out', async () => {
  await start(about(15, 13))
  says(title)
  offline = true
  network(true)
  await pause()
  saysNot(title)
  expect(screen.queryAllByLabelText('Add an entry').length).toBeGreaterThan(0)
  offline = false
  network(true)
  await pause(3000)
  says(title)
})

test('an answer that makes no sense is ignored', async () => {
  await start()
  for (const wrong of [
    ...[null, 'x', [], {}, { ...about(15, 13), latest: { version: '2.1.0' } }],
    // Nobody could install that one, or it would be too old as well.
    ...[{ ...about(15, 13), url: '' }, { ...about(15, 13), url: 'http://example.test' }, about(15, 16)],
  ]) {
    release = wrong
    await act(() => releases.ask(true))
    expect([wrong, releases.get()]).toEqual([wrong, { newer: null, needed: null }])
  }
  saysNot(title)
})

test('whoever is refused at the sign-in gets the page with the new version', async () => {
  await open('/')
  saysNot(title)
  tooOld = true
  release = about(15, 13)
  await signIn()
  says(title)
  says('Get version 2.1.0')
})
