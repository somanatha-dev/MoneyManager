import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// Which server the app talks to: this computer while it is being made, and only the real one when it is finished.

const real = 'https://money.falconaut.in'
const root = join(__dirname, '..')
const { build } = JSON.parse(readFileSync(join(root, 'eas.json'), 'utf8'))

/** Loads the app's requests as they are in one kind of app, and says where one goes, or why it goes nowhere. */
async function goesTo(hostUri: string | undefined, address: string | undefined) {
  const before = process.env.EXPO_PUBLIC_API_URL
  if (address === undefined) delete process.env.EXPO_PUBLIC_API_URL
  else process.env.EXPO_PUBLIC_API_URL = address
  jest.resetModules()
  jest.doMock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { hostUri } } }))
  // This loads Expo, which brings a `fetch` of its own. In the app that happens before anything else.
  require('@/lib/version')
  const fetch = jest.fn(async (_: string) => ({ ok: true, status: 200, json: async () => ({ data: {} }) }))
  globalThis.fetch = fetch as any
  try {
    const { request } = require('@/lib/api') as typeof import('@/lib/api')
    await request('/me').catch((error: Error) => fetch.mock.calls.push([error.message]))
    return fetch.mock.calls[0][0]
  } finally {
    process.env.EXPO_PUBLIC_API_URL = before
    jest.dontMock('expo-constants')
  }
}

test('while the app is being made, nothing goes to the real server', async () => {
  const here = 'http://192.168.1.5:8081/api/v1/me'
  // With Expo Go, also without its checks, and also if somebody left a setting behind.
  for (const left of [undefined, '', real, real + '/']) expect(await goesTo('192.168.1.5:8081', left)).toBe(here)
})

test('a finished app only knows the address it was built with', async () => {
  expect(await goesTo(undefined, real)).toBe(real + '/api/v1/me')
  expect(await goesTo(undefined, real + '/')).toBe(real + '/api/v1/me')
  expect(await goesTo(undefined, undefined)).toMatch(/built without a server address/)
})

test('every kind of build gets the real address, and nothing else sets it', () => {
  expect(build.base.env).toEqual({ EXPO_PUBLIC_API_URL: real })
  for (const kind of ['preview', 'production']) {
    expect(build[kind].extends).toBe('base')
    expect(build[kind].env).toBeUndefined()
    expect(build[kind].developmentClient).toBeUndefined()
    // Android only takes an update with a higher number.
    expect(build[kind].autoIncrement).toBe(true)
  }
  expect(build.preview).toMatchObject({ distribution: 'internal', android: { buildType: 'apk' } })
  // Without a type it is the bundle that Google Play wants.
  expect(build.production.android).toBeUndefined()
})

test('a build with any other address stops', () => {
  const config = (address: string | undefined, onServer = true) => {
    const env: NodeJS.ProcessEnv = { PATH: process.env.PATH, NODE_ENV: 'test' }
    if (address !== undefined) env.EXPO_PUBLIC_API_URL = address
    if (onServer) env.EAS_BUILD = 'true'
    const code = "process.stdout.write(require('./app.config.js')({ config: { name: 'ok' } }).name)"
    try {
      return execFileSync(process.execPath, ['-e', code], { cwd: root, env, stdio: 'pipe' }).toString()
    } catch (error) {
      return String((error as { stderr: Buffer }).stderr)
    }
  }
  expect(config(real)).toBe('ok')
  for (const wrong of [
    undefined,
    '',
    real + '/',
    real + '/api/v1',
    real.replace('https:', 'http:'),
    'https://example.com',
    real + '.example.com',
    'http://192.168.1.5:8081',
  ])
    expect(config(wrong)).toContain('Set EXPO_PUBLIC_API_URL in eas.json to ' + real)
  // Here, nothing has to be set.
  expect(config(undefined, false)).toBe('ok')
})
