import './setup'
import { act, fireEvent, render, screen as lone } from '@testing-library/react-native'
import { screen } from 'expo-router/testing-library'
import { clock, fresh } from '@/domain/model.js'
import { createReporter } from '@/domain/report.js'
import { migrateLedger } from '@/domain/storage.js'
import type { WholeReport } from '@/domain/reports.js'
import { Crash } from '@/shell/Crash'
import { account } from '@/state/account'
import { listenForErrors, reporter } from '@/state/reporter'
import { disk } from '@/state/store'
import { shown } from '@/lib/shown'
import { open, pause, tap, type } from './phone'

// What a phone tells about its own mistakes, and how the super admin reads it. The server's own rules are tested there.
jest.mock('expo-device', () => ({ brand: 'google', modelName: 'Pixel 8', osName: 'Android', osVersion: '17' }))

const boss = { id: 'u1', name: 'Asha Rao', email: 'asha@example.com', phone: '', role: 'Super admin', revision: 1 }
const today = '2026-12-27'
const crash: WholeReport = {
  ...{ id: 'r1', who: 'Ravi Nair', source: 'phone', kind: 'crash', state: 'new', count: 4 },
  ...{ what: 'TypeError: x is not a function', screen: 'Reports, entry', app: '2.0.0 (12)', system: 'Android 17' },
  ...{ device: 'Samsung SM-M146B', first: '2026-12-26T09:00', last: today + 'T21:14' },
  ...{ place: ['total (index.android.bundle:1:2345)'], note: 'I tapped on Reports' },
}
const failed: WholeReport = {
  ...{ ...crash, id: 'r2', who: '', source: 'server', kind: 'error', state: 'seen', count: 1, note: '', place: [] },
  ...{ screen: 'PATCH /entries/:id', app: '', system: '', device: '', last: '2026-12-26T08:00' },
}

let me: any
let prefs: object
let list: WholeReport[]
let space: { used: number; most: number }
let sent: { path: string; method: string; body: any }[]
/** The super admin has money in the same account, as before version 3. */
let both: boolean
let connected: boolean
beforeEach(() => {
  me = boss
  prefs = {}
  list = [crash, failed]
  space = { used: 1048576, most: 536870912 }
  sent = []
  connected = true
  both = false
  globalThis.fetch = jest.fn(async (address: string, { method = 'GET', body }: any) => {
    const path = address.replace('https://money.test/api/v1', '')
    if (!connected) throw new TypeError('Network request failed')
    if (method !== 'GET') sent.push({ path, method, body: body && JSON.parse(body) })
    const done = (data: unknown, status = 200) => ({
      ...{ ok: status < 300, status },
      json: async () => ({ data, meta: { asOf: clock(), revision: 1, mark: 'l.1' } }),
    })
    const [, id] = /^\/admin\/reports\/(\w+)/.exec(path) ?? []
    if (path === '/auth/sessions') return done({ me, token: 'secret', device: 'n'.repeat(43) })
    if (path === '/reports') return done({ ok: true }, 202)
    if (path === '/admin/reports')
      return done({ reports: list.map(({ place: _, note: __, ...report }) => report), space })
    if (id && method === 'DELETE') {
      list = list.filter((report) => report.id !== id)
      return done({ ok: true })
    }
    if (id) {
      const change = method === 'PATCH' ? JSON.parse(body) : {}
      list = list.map((report) => (report.id === id ? { ...report, ...change } : report))
      return done(list.find((report) => report.id === id))
    }
    if (path === '/admin/people') return done({ people: [] })
    if (path === '/me/preferences') return done((prefs = { ...prefs, ...JSON.parse(body) }))
    if (path.startsWith('/bootstrap')) {
      const ledger = { ...migrateLedger(fresh(today)), enabled: false }
      return done({ me, preferences: prefs, ledger: me === boss && !both ? null : ledger })
    }
    return { ok: false, status: 404, json: async () => ({ error: { code: 'NO', message: 'Not here.' } }) }
  }) as any
})
afterEach(() => {
  account.signOut()
  disk.remove('reports')
})

const says = (text: string | RegExp) => expect(screen.queryAllByText(text).length).toBeGreaterThan(0)
const saysNot = (text: string | RegExp) => expect(screen.queryAllByText(text)).toHaveLength(0)
const reported = () => sent.filter(({ path }) => path === '/reports').map(({ body }) => body)
/** A mistake at a place of its own, because each one is only told once. */
let places = 0
function mistake(message = "Cannot read property 'rows' of undefined") {
  const error = new TypeError(message)
  error.stack = `TypeError: ${message}\n    at total (address at index.android.bundle:1:${++places})`
  return error
}
const enter = async () => {
  await account.signIn(me.email, 'right')
  await account.sync(true)
}

test('a mistake is sent with its place, the screen and the kind of phone', async () => {
  await enter()
  Object.assign(shown, { page: 'Reports', sheet: 'entry' })
  const error = mistake()
  reporter.tell('error', error)
  // Again and again, it is still one.
  reporter.tell('error', error)
  await pause()
  expect(reported()).toEqual([
    {
      ...{ kind: 'error', what: "TypeError: Cannot read property 'rows' of undefined", screen: 'Reports, entry' },
      place: [`total (index.android.bundle:1:${places})`],
      ...{ app: expect.stringMatching(/^[\w.]+ \(\w+\)$/), system: 'Android 17', device: 'Google Pixel 8', ago: 0 },
    },
  ])
  // No connection, a refusal of the server and somebody who changed their mind are no mistakes.
  for (const expected of [
    Object.assign(mistake('No connection.'), { status: 0 }),
    Object.assign(mistake(), { name: 'AbortError' }),
    mistake('Network request failed'),
    null,
    'text',
  ])
    reporter.tell('error', expected)
  await pause()
  expect(reported()).toHaveLength(1)
})

test('what closes the app is sent the next time it is open', async () => {
  await enter()
  connected = false
  const before = jest.fn()
  let handler = before as any
  let unhandled: any
  const dev = (globalThis as any).__DEV__
  ;(globalThis as any).__DEV__ = false
  listenForErrors({
    ErrorUtils: { getGlobalHandler: () => before, setGlobalHandler: (next) => (handler = next) },
    HermesInternal: { enablePromiseRejectionTracker: (options: any) => (unhandled = options.onUnhandled) },
  })
  ;(globalThis as any).__DEV__ = dev
  const error = mistake('Rent for Ravi 4500')
  handler(error, true)
  unhandled(1, mistake())
  // The app closes as it always did, and the report is on the phone already.
  expect(before).toHaveBeenCalledWith(error, true)
  const kept = disk.read('reports', Array.isArray)
  expect(kept).toHaveLength(2)
  expect(JSON.stringify(kept)).not.toMatch(/Rent|Ravi|4500/)
  await pause()
  expect(reported()).toHaveLength(0)

  // The app is opened again: another reporter, with what this phone has kept.
  connected = true
  const next = createReporter({ account, kept: disk, about: () => ({}) })
  await next.send()
  expect(reported().map(({ kind, what }) => [kind, what])).toEqual([
    ['crash', 'TypeError'],
    ['error', "TypeError: Cannot read property 'rows' of undefined"],
  ])
  expect(disk.read('reports', Array.isArray)).toBeNull()
  // The one from before still has them in its memory, which a new start would not.
  await reporter.send()
})

test('a mistake of one person is never sent by another', async () => {
  await enter()
  connected = false
  const first = createReporter({ account, kept: disk, about: () => ({}) })
  first.tell('error', mistake())
  await pause()
  account.signOut()
  connected = true
  me = { ...boss, id: 'u2', email: 'mira@example.com', role: 'Member' }
  const next = createReporter({ account, kept: disk, about: () => ({}) })
  await enter()
  await next.send()
  expect(reported()).toHaveLength(0)
  expect(disk.read('reports', Array.isArray)).toHaveLength(1)
  // Back again, it goes.
  account.signOut()
  me = boss
  await enter()
  await first.send()
  await next.send()
  expect(disk.read('reports', Array.isArray)).toBeNull()
})

test('the page after a crash asks what happened, and nobody has to answer', async () => {
  await enter()
  const retry = jest.fn(async () => {})
  await render(<Crash error={mistake('Rent for Ravi')} retry={retry} />)
  await act(async () => {})
  expect(reported()).toEqual([expect.objectContaining({ kind: 'crash', what: 'TypeError' })])
  expect(lone.queryByText(/Ravi/)).toBeNull()
  await fireEvent.changeText(lone.getByLabelText(/What did you do just before/), 'I paid ₹4,500')
  await fireEvent.press(lone.getByLabelText('Send'))
  await pause()
  expect(lone.getByText('Sent. Thank you.')).toBeTruthy()
  // The same crash, so the server does not count it twice.
  expect(reported()[1]).toMatchObject({ kind: 'crash', note: 'I paid #', added: true })
})

test('switched off, only what somebody writes is sent', async () => {
  prefs = { reports: false }
  await enter()
  await render(<Crash error={mistake()} retry={async () => {}} />)
  await act(async () => {})
  expect(reported()).toHaveLength(0)
  expect(lone.getByText(/^If you send this, the person who runs MoneyManager reads it/)).toBeTruthy()
  await act(async () => {
    expect(await reporter.explain('It closed')).toBe(true)
  })
  expect(reported()).toEqual([expect.objectContaining({ note: 'It closed' })])
  expect(reported()[0].added).toBeUndefined()
})

const signIn = async () => {
  await open('/profile')
  await type('Email', me.email)
  await type('Password', 'right')
  await tap('Sign in')
  await pause(2500)
}

test('the super admin reads what broke, and ticks it off', async () => {
  await signIn()
  await tap('Health')
  says('1 new')
  says('Reports page stopped · App 2.0.0 · 4 times New, today, 9:14 pm')
  says('A request failed · Server yesterday, 8:00 am')
  await tap(/^Ravi Nair/)
  says('I tapped on Reports')
  says('Samsung SM-M146B')
  says('Reports, “entry” was open')
  saysNot('total (index.android.bundle:1:2345)')
  await tap('Show the way to the mistake')
  says('total (index.android.bundle:1:2345)')
  expect(sent.at(-1)).toMatchObject({ method: 'PATCH', body: { state: 'seen' } })
  await tap('Solved')
  expect(list[0].state).toBe('solved')
  await pause(600)
  saysNot('1 new')
  await tap(/^The server/)
  await tap('Delete')
  await tap('Keep it')
  expect(list).toHaveLength(2)
  await tap('Delete')
  await tap('Yes, delete')
  expect(list).toHaveLength(1)
})

test('with one account for both, a database that fills up is said on the card, an empty one only in the list', async () => {
  both = true
  await signIn()
  saysNot('Database')
  account.signOut()
  await pause()
  space = { used: 0.71 * 536870912, most: 536870912 }
  await signIn()
  says('Database')
  says(/^When it is full, nobody can save/)
})

test('a member sees what is kept and has a switch, and no reports', async () => {
  me = { ...boss, role: 'Member' }
  await signIn()
  saysNot('Error reports')
  await tap(/^Your privacy/)
  says('Who sees what')
  says('How to leave')
  await tap('Send error reports')
  await pause()
  expect(prefs).toEqual({ reports: false })
})
