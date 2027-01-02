import './setup'
import { createHash } from 'node:crypto'
import * as Local from 'expo-local-authentication'
import * as ScreenCapture from 'expo-screen-capture'
import { act, screen } from 'expo-router/testing-library'
import { AppState as Phone, BackHandler } from 'react-native'
import { clock, fresh } from '@/domain/model.js'
import { migrateLedger } from '@/domain/storage.js'
import { lockSafe } from '@/lib/secret'
import { account } from '@/state/account'
import { lock, mostWrong, tooEasy } from '@/state/lock'
import { find, open, pause, tap, type } from './phone'

// The app lock: every way in, every way that has to stay closed, and that nothing below it gets lost.

jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  digestStringAsync: async (_: string, text: string) =>
    jest.requireActual<typeof import('node:crypto')>('node:crypto').createHash('sha256').update(text).digest('hex'),
  getRandomBytes: (count: number) => jest.requireActual<typeof import('node:crypto')>('node:crypto').randomBytes(count),
}))
jest.mock('expo-screen-capture', () => ({
  preventScreenCaptureAsync: jest.fn(async () => {}),
  allowScreenCaptureAsync: jest.fn(async () => {}),
}))
jest.mock('expo-local-authentication', () => ({
  AuthenticationType: { FINGERPRINT: 1, FACIAL_RECOGNITION: 2, IRIS: 3 },
  SecurityLevel: { NONE: 0, SECRET: 1, BIOMETRIC_WEAK: 2, BIOMETRIC_STRONG: 3 },
  getEnrolledLevelAsync: jest.fn(),
  supportedAuthenticationTypesAsync: jest.fn(async () => [1]),
  authenticateAsync: jest.fn(),
}))
const { authenticateAsync, getEnrolledLevelAsync } = jest.mocked(Local)
const { preventScreenCaptureAsync, allowScreenCaptureAsync } = jest.mocked(ScreenCapture)
const finger = (answer: true | string) =>
  authenticateAsync.mockResolvedValue((answer === true ? { success: true } : { success: false, error: answer }) as any)
const hasFinger = (level: number) => getEnrolledLevelAsync.mockResolvedValue(level)

let who: string
let password: string
let offline: boolean
beforeEach(() => {
  ;[who, password, offline] = ['u1', 'right', false]
  lock.forget('u1')
  jest.clearAllMocks()
  Object.defineProperty(Phone, 'currentState', { configurable: true, value: 'active' })
  hasFinger(0)
  finger('user_cancel')
  globalThis.fetch = jest.fn(async (address: string, { body, method }: any) => {
    const path = address.replace('https://money.test/api/v1', '')
    if (offline) throw new TypeError('Network request failed')
    const me = { id: who, name: 'Asha Rao', email: 'asha@example.com', phone: '', role: 'Member', revision: 1 }
    const reply = (data: object, status = 200) => ({ ok: status < 300, status, json: async () => data })
    const done = (data: unknown) => reply({ data, meta: { asOf: clock(), revision: 1, mark: 'l.1' } })
    if (path === '/auth/sessions')
      return JSON.parse(body).password === password
        ? done({ me, token: 'secret' })
        : reply({ error: { code: 'SIGN_IN', message: 'Email or password is incorrect.' } }, 401)
    if (path === '/auth/confirm' && JSON.parse(body).password !== password)
      return reply({ error: { code: 'REAUTH', message: 'Check your current password.' } }, 403)
    if (path.startsWith('/bootstrap'))
      return done({ me, preferences: {}, ledger: { ...migrateLedger(fresh('2026-12-27')), enabled: false } })
    return method === 'GET' ? reply({ error: { code: 'NO', message: 'Not here.' } }, 404) : done({})
  }) as any
})
afterEach(() => account.signOut())

const says = (text: string | RegExp) => expect(screen.queryAllByText(text).length).toBeGreaterThan(0)
const saysNot = (text: string | RegExp) => expect(screen.queryAllByText(text)).toHaveLength(0)
const hello = 'Hello, Asha'
/** Whether the page below can be reached, also by a screen reader. */
const isShut = () => screen.queryAllByText(hello).length > 0

async function digits(text: string) {
  for (const digit of text) await tap(digit)
  await pause(300)
}
async function moveTo(state: 'background' | 'active') {
  Object.defineProperty(Phone, 'currentState', { configurable: true, value: state })
  const listeners = jest.mocked(Phone.addEventListener).mock.calls.filter(([event]) => event === 'change')
  await act(async () => listeners.forEach(([, listener]) => listener(state)))
  await pause(400)
}
/** Out of the app and back after some seconds. */
async function away(seconds: number) {
  await moveTo('background')
  jest.setSystemTime(Date.now() + seconds * 1000)
  await moveTo('active')
}
async function signIn(path = '/') {
  await open(path)
  await type('Email', 'asha@example.com')
  await type('Password', password)
  await tap('Sign in')
  await pause(2500)
}
/** Switches it on with 6 digits, as somebody would in Profile. */
async function turnOn(pin = '135246') {
  await signIn('/profile')
  await tap('App lock')
  await digits(pin)
  await digits(pin)
}

test('it is off until somebody wants it, and then opens with six digits', async () => {
  await signIn('/profile')
  await away(3600)
  expect(isShut()).toBe(false)
  expect(find('App lock').props.accessibilityState.checked).toBe(false)
  await tap('App lock')
  says('Choose an app password')
  says(/Signing in still needs your normal password/)
  await digits('111111')
  says('That is easy to guess. Choose other digits.')
  await digits('135246')
  await digits('135247')
  says('These two were not the same. Start again.')
  expect(lock.get().kept).toBeNull()
  await digits('135246')
  await digits('135246')
  says('App lock is on.')
  says('Password only')
  // Not the digits themselves, in any form that could be read.
  const kept = lockSafe('u1').read()!
  expect(kept).not.toContain('135246')
  expect(kept).not.toContain(createHash('sha256').update('135246').digest('hex'))

  await away(30)
  expect(isShut()).toBe(false)
  await away(61)
  expect(isShut()).toBe(true)
  await digits('999111')
  says('That was not right. Try again.')
  expect(isShut()).toBe(true)
  await digits('135246')
  expect(isShut()).toBe(false)
  expect(lock.get().kept!.wrong).toBe(0)
})

test('in the background the page is covered at once, and a half typed entry is still there afterwards', async () => {
  await turnOn()
  await tap('Back to Home')
  await tap('Add an entry')
  await tap('4')
  await tap('5')
  await moveTo('background')
  // Covered, but it asks for nothing yet.
  expect(lock.get()).toMatchObject({ covered: true, locked: false })
  expect(isShut()).toBe(false)
  jest.setSystemTime(Date.now() + 120_000)
  await moveTo('active')
  expect(isShut()).toBe(true)
  await digits('135246')
  expect(isShut()).toBe(false)
  says(/45/)
  expect(find('Amount, 45 rupees').props.accessibilityLabel).toBeTruthy()
})

test('the back button leaves the app instead of closing what is below', async () => {
  const exit = jest.spyOn(BackHandler, 'exitApp').mockImplementation(() => {})
  const listen = jest.spyOn(BackHandler, 'addEventListener')
  await turnOn()
  await tap(/^Categories/)
  await away(61)
  // The phone asks whoever listens last, and goes on until somebody has dealt with it.
  const asked = listen.mock.calls.map(([, listener]) => listener).reverse()
  expect(asked.some((listener) => (listener as () => boolean)())).toBe(true)
  expect(exit).toHaveBeenCalledTimes(1)
  await digits('135246')
  expect(screen.queryAllByLabelText('Close').length).toBeGreaterThan(0)
  exit.mockRestore()
  listen.mockRestore()
})

test('wrong tries have to wait, and after ten only the normal password opens it', async () => {
  await turnOn()
  await away(61)
  for (let i = 0; i < 4; i++) await digits('222333')
  says('That was not right. Try again.')
  await digits('222333')
  says(/^Too many wrong tries\. Wait (?:30|29) seconds\.$/)
  // Not even the right digits count now, and setting the clock back does not make the wait longer.
  expect(await lock.check('135246')).toBe(false)
  expect(lock.get().kept!.wrong).toBe(5)
  jest.setSystemTime(Date.now() - 86400_000)
  expect(lock.wait()).toBeLessThanOrEqual(30_000)
  jest.setSystemTime(Date.now() + 2 * 86400_000)
  while (!lock.isBlocked()) {
    expect(await lock.check('222333')).toBe(false)
    jest.setSystemTime(Date.now() + 301_000)
  }
  expect(lock.get().kept!.wrong).toBe(mostWrong)
  expect(await lock.check('135246')).toBe(false)
  await pause(600)
  says(/That was wrong 10 times\. Use the password you sign in with\./)
  await tap('Use the password you sign in with')
  await type('Password', 'wrong one')
  await tap('Open the app')
  says('Check your current password.')
  expect(lock.get().locked).toBe(true)
  await type('Password', 'right')
  await tap('Open the app')
  expect(isShut()).toBe(false)
  expect(lock.get().kept).toBeNull()
  expect(account.get().me?.id).toBe('u1')
  says('The app lock is off. You can set it up again in Profile.')
})

test('a forgotten password needs the internet once, and says so', async () => {
  await turnOn()
  await away(61)
  await tap('Forgot it?')
  offline = true
  await type('Password', 'right')
  await tap('Open the app')
  says(/Check your internet/)
  expect(lock.get().locked).toBe(true)
  await tap('Back')
  await digits('135246')
  expect(isShut()).toBe(false)
})

test('the finger opens it, and the password whenever the finger does not', async () => {
  hasFinger(3)
  await signIn('/profile')
  await tap('App lock')
  await digits('135246')
  await digits('135246')
  says('How should it open?')
  says('Fingerprint, or password')
  // It has to work once before anybody relies on it.
  await tap('Switch on')
  says(/The finger was not checked/)
  expect(lock.get().kept).toBeNull()
  finger(true)
  await tap('Switch on')
  says('App lock is on.')
  expect(lock.get().kept!.finger).toBe(true)
  // The PIN of the phone itself never opens it.
  expect(authenticateAsync).toHaveBeenLastCalledWith(
    expect.objectContaining({ disableDeviceFallback: true, biometricsSecurityLevel: 'strong' })
  )
  await pause(3500)

  await away(61)
  // It asked by itself, and that was enough.
  expect(isShut()).toBe(false)
  finger('user_cancel')
  await pause(3500)
  await away(61)
  expect(isShut()).toBe(true)
  await digits('135246')
  expect(isShut()).toBe(false)
  finger('lockout')
  await away(61)
  says('Your finger does not work right now. Use the password.')
  expect(screen.queryAllByLabelText('Use your finger')).toHaveLength(0)
  await digits('135246')
  expect(isShut()).toBe(false)
})

test('the window of the finger does not lock the app in a circle, also with "At once"', async () => {
  hasFinger(3)
  finger(true)
  await signIn('/profile')
  await tap('App lock')
  await digits('135246')
  await digits('135246')
  await tap('Switch on')
  await act(async () => lock.change({ after: 0 }))
  await pause(3500)
  // Android says "background" while the window is open, and "active" after it has closed.
  let answer: (value: any) => void = () => {}
  authenticateAsync.mockImplementation(() => new Promise((resolve) => (answer = resolve)))
  await away(1)
  expect(isShut()).toBe(true)
  await moveTo('background')
  await act(async () => answer({ success: true }))
  await moveTo('active')
  expect(isShut()).toBe(false)
  // Really leaving still locks at once. This time the phone never answers, and the password opens it.
  await pause(3500)
  await away(1)
  expect(isShut()).toBe(true)
  await digits('135246')
  expect(isShut()).toBe(false)
  await away(61)
  expect(isShut()).toBe(true)
  await digits('135246')
})

test('a simple face does not count, and a phone without a finger only offers the password', async () => {
  hasFinger(2)
  await signIn('/profile')
  await tap('App lock')
  await digits('135246')
  await digits('135246')
  says('App lock is on.')
  expect(lock.get().kept!.finger).toBe(false)
  expect(authenticateAsync).not.toHaveBeenCalled()
})

test('changing it or switching it off needs the password first', async () => {
  await turnOn()
  expect(preventScreenCaptureAsync).toHaveBeenCalledWith('lock')
  await tap(/^App lock, Password only/)
  saysNot('Lock again after')
  await digits('135246')
  says('Lock again after')
  await tap('5 minutes')
  await tap('Hide in recent apps')
  expect(allowScreenCaptureAsync).toHaveBeenCalledWith('lock')
  expect(lock.get().kept).toMatchObject({ after: 300, hide: false })
  await tap(/^Change the app password/)
  await tap('Use letters instead')
  await type('App password', 'short')
  await tap('Continue')
  says(/Use at least 6 letters/)
  await type('App password', 'Lötus 7')
  await tap('Continue')
  await type('App password', 'Lötus 7')
  await tap('Continue')
  says('Lock again after')
  // The other settings stay as they were.
  expect(lock.get().kept).toMatchObject({ kind: 'text', after: 300, hide: false })
  await tap('Done')
  await away(299)
  expect(isShut()).toBe(false)
  await away(301)
  expect(isShut()).toBe(true)
  await type('App password', 'Lötus 7')
  await tap('Open')
  expect(isShut()).toBe(false)
  await tap('App lock')
  says('Switch the app lock off?')
  await type('App password', 'something')
  await tap('Open')
  expect(lock.get().kept).not.toBeNull()
  await type('App password', 'Lötus 7')
  await tap('Open')
  says('App lock is off.')
  expect(lockSafe('u1').read()).toBeNull()
})

test('it belongs to one person, and signing in is not asked twice', async () => {
  await turnOn()
  account.signOut()
  await pause()
  await away(3600)
  // The page for signing in is not locked, and whoever comes in with the normal password is in.
  expect(isShut()).toBe(false)
  await type('Email', 'asha@example.com')
  await type('Password', 'right')
  await tap('Sign in')
  await pause(2500)
  expect(isShut()).toBe(false)
  await away(61)
  expect(isShut()).toBe(true)
  await digits('135246')
  account.signOut()
  who = 'u2'
  await pause()
  await type('Email', 'ravi@example.com')
  await type('Password', 'right')
  await tap('Sign in')
  await pause(2500)
  await away(3600)
  expect(isShut()).toBe(false)
})

test('a file that is being shared does not lock it, but only for a while', async () => {
  await turnOn()
  await act(async () => lock.change({ after: 0 }))
  const share = (seconds: number) => act(() => lock.outside(() => away(seconds)))
  await share(120)
  expect(isShut()).toBe(false)
  await pause(3500)
  await share(301)
  expect(isShut()).toBe(true)
  await digits('135246')
})

test('a closed app is locked when it opens, and a damaged entry never locks anybody out', async () => {
  await turnOn()
  const load = () => {
    let state: any
    jest.isolateModules(() => {
      const { lock: fresh } = require('@/state/lock')
      fresh.use('u1')
      state = fresh.get()
    })
    return state
  }
  expect(load()).toMatchObject({ locked: true, covered: false })
  for (const damaged of ['', '{', '7', '{"who":"u1"}']) {
    lockSafe('u1').write(damaged)
    expect([damaged, load().kept, load().locked]).toEqual([damaged, null, false])
  }
})

test('setting the clock back never keeps it open', async () => {
  await turnOn()
  await act(() => lock.outside(async () => {}))
  await moveTo('background')
  jest.setSystemTime(Date.now() - 3600_000)
  await moveTo('active')
  expect(isShut()).toBe(true)
  await digits('135246')
})

test('easy ones are refused', () => {
  for (const easy of ['000000', '123456', '654321', '777777', '234567']) expect(tooEasy('digits', easy)).toMatch(/easy/)
  for (const good of ['135246', '112233', '908172', '121212']) expect(tooEasy('digits', good)).toBe('')
  expect(tooEasy('text', '     a ')).toMatch(/at least 6/)
  expect(tooEasy('text', 'lotus7')).toBe('')
})
