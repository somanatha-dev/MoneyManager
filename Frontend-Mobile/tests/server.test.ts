import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// Which server the app talks to: this computer while it is being made, and only the real one when it is finished. And
// that every finished app, also after a fix over the air, is one that people can use and update.

const real = 'https://money.falconaut.in'
const own = 'in.falconaut.moneymanager'
const read = (file: string) => JSON.parse(readFileSync(join(__dirname, '..', file), 'utf8'))

/** Loads the app's requests as they are in one kind of app, and says where one goes, or why it goes nowhere. */
async function goesTo(hostUri: string | undefined, applicationId: string, setting?: string) {
  if (setting !== undefined) process.env.EXPO_PUBLIC_API_URL = setting
  jest.resetModules()
  jest.doMock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { hostUri } } }))
  jest.doMock('expo-application', () => ({ applicationId, nativeBuildVersion: '12' }))
  // This loads Expo, which brings a `fetch` of its own. In the app that happens before anything else.
  require('@/lib/version')
  const fetch = jest.fn(async (_: string) => ({ ok: true, status: 200, json: async () => ({ data: {} }) }))
  globalThis.fetch = fetch as any
  try {
    const { request } = require('@/lib/api') as typeof import('@/lib/api')
    await request('/me').catch((error: Error) => fetch.mock.calls.push([error.message]))
    return fetch.mock.calls[0][0]
  } finally {
    delete process.env.EXPO_PUBLIC_API_URL
    jest.dontMock('expo-constants')
    jest.dontMock('expo-application')
  }
}

test('while the app is being made, nothing goes to the real server', async () => {
  const here = 'http://192.168.1.5:8081/api/v1/me'
  // With Expo Go, also without its checks, and also if somebody left a setting behind.
  for (const left of [undefined, '', real])
    expect(await goesTo('192.168.1.5:8081', 'host.exp.exponent', left)).toBe(here)
  // Without a computer to ask, it asks nobody.
  expect(await goesTo(undefined, 'host.exp.exponent', real)).toMatch(/does not know which server/)
})

test('a finished app knows the real server, and no setting can change or remove it', async () => {
  for (const setting of [undefined, '', 'https://example.com'])
    expect(await goesTo(undefined, own, setting)).toBe(real + '/api/v1/me')
  expect(read('src/lib/address.json')).toEqual({ server: real })
})

test('every build is one that people can install over the last one', () => {
  const { base, ...kinds } = read('eas.json').build
  expect(Object.keys(kinds)).toEqual(['production', 'store'])
  // Android only takes an app with a higher number. Without a channel, no fix would ever arrive.
  expect(base).toMatchObject({ autoIncrement: true, channel: 'production' })
  for (const kind of Object.values<any>(kinds)) {
    expect(kind.extends).toBe('base')
    // Settings here would count for builds only, and be missing in every fix over the air.
    for (const name of ['env', 'environment', 'channel', 'autoIncrement', 'developmentClient'])
      expect([name, kind[name]]).toEqual([name, undefined])
  }
  expect(base.env).toBeUndefined()
  expect(kinds.production).toMatchObject({ distribution: 'internal', android: { buildType: 'apk' } })
  // Without a type it is the bundle that Google Play wants.
  expect(kinds.store.android).toBeUndefined()
  expect(read('app.json').expo.android.package).toBe(own)
})

test('fixes only reach apps with the same native part, and never make the app wait', () => {
  const { extra, runtimeVersion, updates, version } = read('app.json').expo
  expect(runtimeVersion).toEqual({ policy: 'appVersion' })
  expect(updates).toEqual({ url: 'https://u.expo.dev/' + extra.eas.projectId, fallbackToCacheTimeout: 0 })
  expect(version).toMatch(/^\d+\.\d+\.\d+$/)
})

test('the app cannot look at photos or files, whatever its packages would like', () => {
  const { blockedPermissions, permissions } = read('app.json').expo.android
  expect(permissions).toBeUndefined()
  const blocked = blockedPermissions.map((name: string) => name.replace('android.permission.', ''))
  for (const name of ['READ_MEDIA_IMAGES', 'READ_EXTERNAL_STORAGE', 'WRITE_EXTERNAL_STORAGE', 'SYSTEM_ALERT_WINDOW'])
    expect(blocked).toContain(name)
  // Since Android 14, expo-screen-capture needs it as soon as the app starts. Without it 2.0.0 closed at every start.
  expect(blocked).not.toContain('DETECT_SCREEN_CAPTURE')
})
