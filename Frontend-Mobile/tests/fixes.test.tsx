import './setup'
import * as Updates from 'expo-updates'
import { screen } from 'expo-router/testing-library'
import { AppState as Phone } from 'react-native'
import { clock, fresh } from '@/domain/model.js'
import { migrateLedger } from '@/domain/storage.js'
import { account } from '@/state/account'
import { lookForFix } from '@/state/fixes'
import { find, open, pause, tap, type } from './phone'

// Small fixes over the air, in a finished app that already runs one.
jest.mock('@/lib/version', () => ({
  ...{ isOwn: true, build: 12, version: '2.0.0', fix: { id: '1a2b3c4d', made: new Date('2026-12-26T14:20:00Z') } },
  appHeader: 'android 2.0.0 (12) update-1a2b3c4d',
}))
jest.mock('expo-updates', () => ({
  isEnabled: true,
  channel: 'production',
  checkForUpdateAsync: jest.fn(),
  fetchUpdateAsync: jest.fn(async () => ({})),
  reloadAsync: jest.fn(async () => {}),
  setUpdateRequestHeadersOverride: jest.fn(),
}))
const { checkForUpdateAsync, fetchUpdateAsync, reloadAsync, setUpdateRequestHeadersOverride } = jest.mocked(Updates)
const found = (result: object) =>
  checkForUpdateAsync.mockResolvedValue({ isAvailable: false, isRollBackToEmbedded: false, ...result } as any)

let role: string
beforeEach(() => {
  role = 'Super admin'
  jest.clearAllMocks()
  found({})
  globalThis.fetch = jest.fn(async (address: string) => {
    const path = address.replace('https://money.test/api/v1', '')
    const me = { id: 'u1', name: 'Asha Rao', email: 'asha@example.com', phone: '', role, revision: 1 }
    const data =
      path === '/auth/sessions'
        ? { me, token: 'secret' }
        : path === '/admin/people'
          ? { people: [] }
          : { me, preferences: {}, ledger: { ...migrateLedger(fresh('2026-12-27')), enabled: false } }
    const meta = { asOf: clock(), revision: 1, mark: 'l.1' }
    return path.startsWith('/bootstrap') || path.startsWith('/auth') || path === '/admin/people'
      ? { ok: true, status: 200, json: async () => ({ data, meta }) }
      : { ok: false, status: 404, json: async () => ({ error: { code: 'NO', message: 'Not here.' } }) }
  }) as any
})
afterEach(() => account.signOut())

async function openProfile() {
  await open('/profile')
  await type('Email', 'asha@example.com')
  await type('Password', 'right')
  await tap('Sign in')
  await pause(2500)
}

test('an open app looks for a fix once an hour, and never starts again by itself', async () => {
  const later = (minutes: number) => jest.setSystemTime(Date.now() + minutes * 60_000)
  later(61)
  found({ isAvailable: true })
  await lookForFix()
  await lookForFix()
  later(30)
  await lookForFix()
  expect([checkForUpdateAsync.mock.calls.length, fetchUpdateAsync.mock.calls.length]).toEqual([1, 1])
  // One that was taken back has to arrive as well.
  later(31)
  found({ isRollBackToEmbedded: true })
  await lookForFix()
  expect(fetchUpdateAsync).toHaveBeenCalledTimes(2)
  later(61)
  found({})
  await lookForFix()
  expect(fetchUpdateAsync).toHaveBeenCalledTimes(2)
  // Without a connection nothing happens, and nobody sees an error.
  later(61)
  checkForUpdateAsync.mockRejectedValue(new Error('Network request failed'))
  await lookForFix()
  expect(reloadAsync).not.toHaveBeenCalled()
})

test('coming back to the app looks for a fix', async () => {
  await openProfile()
  jest.setSystemTime(Date.now() + 2 * 3600_000)
  checkForUpdateAsync.mockClear()
  // React Native only pretends to listen in a test, and remembers who asked.
  for (const [event, listener] of jest.mocked(Phone.addEventListener).mock.calls)
    if (event === 'change') listener('active')
  await pause()
  expect(checkForUpdateAsync).toHaveBeenCalledTimes(1)
})

test('Profile says which version runs, and the super admin can get fixes first', async () => {
  await openProfile()
  expect(screen.getAllByText('Version 2.0.0').length).toBeGreaterThan(0)
  expect(screen.getAllByText('Build 12, fixed 26 Dec, 7:50 pm').length).toBeGreaterThan(0)
  expect(find('Get fixes first').props.accessibilityState.checked).toBe(false)
  await tap('Get fixes first')
  expect(setUpdateRequestHeadersOverride).toHaveBeenCalledWith({ 'expo-channel-name': 'preview' })
  expect(reloadAsync).toHaveBeenCalledTimes(1)
})

test('nobody else can choose that', async () => {
  role = 'Member'
  await openProfile()
  expect(screen.getAllByText('Version 2.0.0').length).toBeGreaterThan(0)
  expect(screen.queryAllByLabelText('Get fixes first')).toHaveLength(0)
})
