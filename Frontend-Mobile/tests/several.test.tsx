import './setup'
import { act, screen } from 'expo-router/testing-library'
import { AppState as Phone } from 'react-native'
import { clock, fresh } from '@/domain/model.js'
import { migrateLedger } from '@/domain/storage.js'
import { lockSafe, oldSession, sessionSafe } from '@/lib/secret'
import { account, several } from '@/state/account'
import { lock } from '@/state/lock'
import { loadReminders } from '@/state/store'
import type { LedgerData, Me } from '@/types'
import { find, keep, kept, open, pause, tap, type } from './phone'

// Several accounts in one app, as circles to choose from. Nothing of one may ever get into another.
const person = (id: string, name: string, role = 'Member') =>
  ({ id, name, email: name.toLowerCase() + '@example.com', phone: '', role, revision: 1 }) as Me
const asha = person('a1', 'Asha')
const shop = person('b2', 'Shop')
const boss = person('c3', 'Kavya', 'Super admin')
const spend = (id: string, note: string) => ({
  ...{ id, type: 'expense', amount: 5000, cat: 'food', note },
  ...{ date: '2026-12-27', time: '10:00', clears: '2026-12-27' },
})
type Asked = { path: string; method: string; body: any; who: string }
let people: Record<string, Me>
let ledgers: Record<string, LedgerData | null>
let asked: Asked[]
/** Keys that still open something. */
let keys: Set<string>
let offline: boolean
/** Answers wait here until a test lets them go. */
let held: ((path: string) => Promise<void> | undefined) | null
const wrong: string[] = []

beforeEach(() => {
  // Only the app of this test is still listening.
  ;(Phone.addEventListener as jest.Mock).mockClear()
  people = Object.fromEntries([asha, shop, boss].map((me) => [me.id, { ...me }]))
  const book = (note: string) => {
    const ledger = { ...migrateLedger(fresh('2026-12-27')), enabled: false }
    return { ...ledger, rows: [spend('e-' + note, note + ' lunch')] } as LedgerData
  }
  ledgers = { a1: book('Asha'), b2: book('Shop'), c3: null }
  asked = []
  keys = new Set()
  offline = false
  held = null
  globalThis.fetch = jest.fn(async (address: string, { method = 'GET', body: text, headers }: any = {}) => {
    if (offline) throw new TypeError('Network request failed')
    const path = address.replace('https://money.test/api/v1', '')
    const body = text ? JSON.parse(text) : null
    const answer = (data: unknown, status = 200) => ({ ok: status < 300, status, json: async () => data })
    const done = (data: unknown) =>
      answer({ data, meta: { asOf: clock(), revision: 1 + asked.length, mark: 'l.' + asked.length } })
    const refused = (status: number, code: string) => answer({ error: { code, message: 'No.' } }, status)
    const give = (me: Me) => {
      const token = `key-${me.id}-${asked.length}`
      keys.add(token)
      return { me, token, device: me.id.padEnd(43, 'x') }
    }
    const token = headers.Authorization?.slice(7) ?? ''
    const who = token.split('-')[1] ?? ''
    asked.push({ path: path.split('?')[0], method, body, who })
    if (path === '/auth/sessions') {
      const me = Object.values(people).find(({ email }) => email === body.email)
      return me && body.password === 'right' ? done(give(me)) : refused(401, 'SIGN_IN')
    }
    if (!token) return refused(401, 'AUTH_REQUIRED')
    // The key always has to belong to the account it is used for.
    if (headers['X-Account'] && headers['X-Account'] !== who) wrong.push(path)
    if (!keys.has(token)) return refused(401, 'AUTH_REQUIRED')
    await held?.(path)
    const me = people[who]
    if (path === '/auth/session' && method === 'DELETE') keys.delete(token)
    if (path === '/me/apart') {
      const made = person('d4', me.name, 'Super admin')
      people.d4 = { ...made, email: me.email }
      people[who] = { ...me, name: body.name, email: body.email, role: 'Member', verified: false }
      return done(give(people.d4))
    }
    if (path.startsWith('/bootstrap')) return done({ me, preferences: {}, ledger: ledgers[who] })
    if (path === '/entries' && method === 'POST') {
      const row = { ...spend('new', 'Later'), ...body }
      ledgers[who] = { ...ledgers[who]!, rows: [...ledgers[who]!.rows, row] }
      return done({ ledger: ledgers[who] })
    }
    if (path === '/admin/people') return done({ people: [] })
    if (path === '/admin/reports') return done({ reports: [] })
    return refused(404, 'NOT_FOUND')
  }) as any
})
afterEach(async () => {
  jest.useFakeTimers({ now: Date.now() })
  offline = false
  held = null
  // The next test begins with an empty phone.
  for (const { id, out } of several.get().list) {
    several.stopAdding()
    if (out) await account.signIn(people[id].email, 'right')
    else several.go(id)
    await pause(1600)
    account.signOut()
    await pause(1600)
  }
  lock.turnOff()
  jest.useRealTimers()
  expect(wrong).toEqual([])
  expect(several.get().list).toEqual([])
})

const shown = (text: string | RegExp) => screen.queryAllByText(text).length > 0
const labelled = (label: string | RegExp) => screen.queryAllByLabelText(label).length > 0
const names = () => several.get().list.map(({ name }) => name)
async function signIn({ email }: Me) {
  await type('Email', email)
  await type('Password', 'right')
  await tap('Sign in')
  await pause(2500)
}
/** From Profile, as somebody does it. */
async function add(me: Me) {
  await open('/profile')
  await tap('Add account')
  await signIn(me)
}
const moveTo = async (state: string) => {
  const { calls } = (Phone.addEventListener as jest.Mock).mock
  await act(async () => calls.forEach(([, listener]: any) => listener(state)))
}

test('with one account the app opens as always, and Profile offers to add another', async () => {
  await open('/')
  await signIn(asha)
  expect(labelled('Add an entry')).toBe(true)
  expect(shown('Choose an account')).toBe(false)
  await open('/profile')
  expect(shown('Accounts')).toBe(true)
  expect(labelled('Asha, open now')).toBe(true)
  await tap('Add account')
  expect(shown('Sign in with its email and password. The others stay signed in.')).toBe(true)
  // Nothing has happened yet, and one tap leads back.
  await tap('Back')
  expect(labelled('Asha, open now')).toBe(true)
})

test('a second account comes beside the first, and one tap leads from one to the other', async () => {
  await open('/')
  await signIn(asha)
  await open('/activity')
  expect(shown('Asha lunch')).toBe(true)
  await add(shop)
  expect(names()).toEqual(['Asha', 'Shop'])
  expect(account.get().me?.id).toBe('b2')
  await open('/activity')
  expect([shown('Shop lunch'), shown('Asha lunch')]).toEqual([true, false])
  // Nobody was signed out for it.
  expect(asked.filter(({ method, path }) => method === 'DELETE' && path === '/auth/session')).toEqual([])

  await open('/profile')
  expect(shown('Switch account')).toBe(true)
  await tap('Switch to Asha')
  await pause(1600)
  expect(account.get().me?.id).toBe('a1')
  await open('/activity')
  expect([shown('Shop lunch'), shown('Asha lunch')]).toEqual([false, true])
})

test('the circle covers the change for a second, and then the next account is there', async () => {
  await open('/')
  await signIn(asha)
  await add(shop)
  await open('/profile')
  const states: string[] = []
  const stop = several.subscribe(() => states.push(several.get().open))
  const after = async (time: number) => {
    await pause(time)
    const { going, covered, open: id } = several.get()
    return { going, covered, id }
  }
  several.go('a1')
  // At first it is only on its way, and nothing below it has changed.
  expect(await after(30)).toEqual({ going: 'a1', covered: false, id: 'b2' })
  expect(await after(300)).toEqual({ going: 'a1', covered: true, id: 'a1' })
  expect(screen).toHavePathname('/')
  // It takes a second, so that it can be seen what happens.
  expect(await after(500)).toEqual({ going: 'a1', covered: true, id: 'a1' })
  expect(await after(250)).toEqual({ going: '', covered: false, id: 'a1' })
  // Nobody was open in between, so every page was drawn once.
  expect(states).not.toContain('')
  stop()
})

test('the super admin is one of the circles, and opens the super admin page', async () => {
  await open('/')
  await signIn(asha)
  await add(boss)
  expect(screen).toHavePathname('/control')
  expect(shown('Super admin')).toBe(true)
  // From there, the circle at the top leads to all of them.
  await tap('Switch account')
  expect(shown('Choose an account')).toBe(true)
  expect(labelled('Kavya, Super admin')).toBe(true)
  // Neither an address nor an amount is on this page.
  expect(shown(/@|₹/)).toBe(false)
  await tap('Asha')
  await pause(1600)
  expect(shown('Super admin')).toBe(false)
  expect(labelled('Add an entry')).toBe(true)
})

test('opening the app shows the circles, and asks nothing for anybody before one is chosen', async () => {
  await open('/')
  await signIn(asha)
  await add(shop)
  account.flush()
  let again: any
  asked = []
  jest.isolateModules(() => {
    again = require('@/state/account')
  })
  expect(again.several.get()).toMatchObject({ choosing: true, open: '' })
  expect(again.account.get().me).toBeNull()
  expect(asked).toEqual([])
  // While the circles are there, the copies on the phone are read. Nothing is asked or shown.
  again.several.prepare()
  await pause(300)
  expect([asked, again.several.get().open]).toEqual([[], ''])
  const reads = jest.spyOn(localStorage, 'getItem')
  again.several.go('a1')
  await pause(1600)
  expect(reads.mock.calls.filter(([name]) => name.includes(':account:'))).toEqual([])
  reads.mockRestore()
  expect(again.account.get()).toMatchObject({ me: { id: 'a1' }, loaded: true })
  expect(again.account.get().db.rows[0].note).toBe('Asha lunch')
})

test('an app from before there could be several goes on without signing in, and with its lock', async () => {
  const me = { ...asha, name: 'Asha Rao' }
  keys.add('key-a1-old')
  ledgers.a1 = { ...ledgers.a1!, rows: [...ledgers.a1!.rows, spend('e-new', 'From elsewhere')] as LedgerData['rows'] }
  const copy = { db: { ...ledgers.b2!, rows: [spend('e-old', 'On this phone')] }, revision: 1, mark: 'l.0' }
  keep('owner', me)
  keep('account:a1', { ...copy, me, people: [], prefs: {}, prefsToSend: {} })
  keep('waiting:a1', [
    { key: 'k1', command: ['/entries', spend('e-wait', 'Waits')], news: { changes: null }, message: '' },
  ])
  keep('reminders', { sent: ['2026-12-27'] })
  oldSession.write('key-a1-old')
  const kind = { kind: 'digits', salt: 's', hash: 'h', finger: false, after: 60, hide: true, wrong: 0, until: 0 }
  lockSafe().write(JSON.stringify({ who: 'a1', ...kind }))
  let now: any
  let itsLock: any
  const ask = globalThis.fetch
  jest.isolateModules(() => {
    now = require('@/state/account')
    itsLock = require('@/state/lock').lock
  })
  // Loading everything anew puts the real one back.
  globalThis.fetch = ask
  expect(now.several.get()).toMatchObject({ open: 'a1', choosing: false, list: [{ id: 'a1', name: 'Asha Rao' }] })
  expect(itsLock.get()).toMatchObject({ locked: true, kept: { who: 'a1' } })
  // What is on the phone is there at once, with what waits.
  expect(now.account.get()).toMatchObject({ me: { id: 'a1' }, loaded: true, waiting: [{ key: 'k1' }] })
  await now.account.sync(true)
  await pause()
  expect(asked.filter(({ path }) => path === '/auth/sessions')).toEqual([])
  expect(new Set(asked.map(({ who }) => who))).toEqual(new Set(['a1']))
  expect(asked.filter(({ path }) => path === '/entries')).toHaveLength(1)
  expect(now.account.get().db.rows.map(({ note }: any) => note)).toContain('From elsewhere')
  expect(loadReminders('a1')).toEqual({ sent: ['2026-12-27'] })
  // The next start finds it in its new place.
  expect(sessionSafe('a1').read()).toBe('key-a1-old')
  now.account.signOut()
  expect([oldSession.read(), sessionSafe('a1').read()]).toEqual([null, null])
  lockSafe().remove()
  localStorage.clear()
})

test('after a while the circles come back, but not over something half typed', async () => {
  await open('/')
  await signIn(asha)
  await add(shop)
  const away = async (minutes: number) => {
    await moveTo('background')
    jest.setSystemTime(Date.now() + minutes * 60_000)
    await moveTo('active')
    await pause()
  }
  await away(10)
  expect(shown('Choose an account')).toBe(false)
  ;(Phone.addEventListener as jest.Mock).mockClear()
  await open('/')
  await tap('Add an entry')
  await away(20)
  expect(shown('Choose an account')).toBe(false)
  await tap('Close')
  await away(20)
  expect(shown('Choose an account')).toBe(true)
  await tap('Shop')
  await pause(1600)
  expect(account.get().me?.id).toBe('b2')
})

test('what one account could not send goes out with its own key while another is open', async () => {
  await open('/')
  await signIn(asha)
  await add(shop)
  offline = true
  const { db } = account.get()
  const row = spend('offline', 'Offline')
  await act(async () => {
    account.save(['/entries', row], { ...db!, rows: [...db!.rows, row] } as LedgerData)
  })
  await pause()
  await open('/profile')
  await tap('Switch to Asha')
  await pause(1600)
  offline = false
  await pause(40_000)
  const sent = asked.filter(({ path, method }) => path === '/entries' && method === 'POST')
  expect(sent.at(-1)).toMatchObject({ who: 'b2', body: { note: 'Offline' } })
  expect(ledgers.a1!.rows).toHaveLength(1)
  expect(account.get().db!.rows.map(({ note }) => note)).toEqual(['Asha lunch'])
  expect(kept('waiting:b2')).toEqual([])
})

test('an answer that comes too late reaches nobody else', async () => {
  await open('/')
  await signIn(asha)
  await add(shop)
  let letGo = () => {}
  held = (path) => (path === '/me/history' ? new Promise((done) => (letGo = done)) : undefined)
  const late = account.call('/me/history').then(
    () => 'answer',
    (error) => error.message
  )
  await pause(100)
  several.go('a1')
  await pause(1600)
  letGo()
  expect(await late).toBe('Another account is open now.')
})

test('signed out from somewhere else, its circle stays and asks for the password', async () => {
  await open('/')
  await signIn(asha)
  await add(shop)
  for (const key of keys) if (key.startsWith('key-b2')) keys.delete(key)
  await act(async () => void (await account.sync(true)))
  await pause(1600)
  expect(shown('Choose an account')).toBe(true)
  await tap('Shop, Enter password')
  expect(find('Email').props.value).toBe('shop@example.com')
  await tap('Back to the accounts')
  expect(shown('Choose an account')).toBe(true)
  await tap('Shop, Enter password')
  await signIn(shop)
  expect(account.get().me?.id).toBe('b2')
  expect(several.get().list.some(({ out }) => out)).toBe(false)
})

test('signing out takes one account from this phone, and the one that is left opens', async () => {
  await open('/')
  await signIn(asha)
  await add(shop)
  await open('/profile')
  await tap('Sign out')
  expect(shown(/The other accounts on this phone stay\.$/)).toBe(true)
  await tap('Sign out')
  await pause(1500)
  expect(names()).toEqual(['Asha'])
  expect(account.get().me?.id).toBe('a1')
  expect(sessionSafe('b2').read()).toBeNull()
  expect(kept('account:b2')).toBeNull()
  expect(shown('Choose an account')).toBe(false)
})

test('each account has its own app lock, which asks every time it is opened', async () => {
  await open('/')
  await signIn(asha)
  await act(() => lock.turnOn({ who: 'a1', kind: 'digits', words: '135246', finger: false }))
  await add(shop)
  expect(lock.get()).toMatchObject({ kept: null, locked: false })
  await open('/profile')
  await tap('Switch to Asha')
  await pause(1600)
  expect(lock.get()).toMatchObject({ kept: { who: 'a1' }, locked: true })
  expect(shown('Hello, Asha')).toBe(true)
  await act(async () => lock.open())
  await open('/profile')
  await tap('Switch to Shop')
  await pause(1600)
  expect(lock.get()).toMatchObject({ kept: null, locked: false })
  expect(account.get().me?.id).toBe('b2')
})

test('the money of the super admin gets an account of its own, and then both are here', async () => {
  ledgers.c3 = { ...ledgers.a1!, rows: [spend('e-mine', 'My own')] as LedgerData['rows'] }
  await open('/')
  await signIn(boss)
  await open('/profile')
  await tap('Create my account')
  expect(shown('Each account needs an email address of its own.')).toBe(true)
  await type('Email for your own account', 'kavya@example.com')
  await type('Password for it', 'my-own-password')
  await tap('Create my account')
  expect(shown('The super admin keeps this address. Use another one.')).toBe(true)
  await type('Name', 'Somnath')
  await type('Email for your own account', 'somnath@example.com')
  await tap('Create my account')
  await pause(1600)
  expect(names()).toEqual(['Somnath', 'Kavya'])
  expect(shown('Choose an account')).toBe(true)
  await tap('Somnath')
  await pause(1600)
  expect(account.get()).toMatchObject({ me: { id: 'c3', role: 'Member' } })
  expect(account.get().db!.rows.map(({ note }) => note)).toEqual(['My own'])
  await act(async () => several.choose())
  await tap('Kavya, Super admin')
  await pause(1600)
  expect(account.get()).toMatchObject({ me: { id: 'd4', role: 'Super admin' }, db: null })
  expect(shown('Super admin')).toBe(true)
})

test('there is room for five', async () => {
  await open('/')
  await signIn(asha)
  for (const [id, name] of [
    ['e5', 'Trip'],
    ['f6', 'Home'],
    ['b2', 'Shop'],
    ['c3', 'Kavya'],
  ]) {
    people[id] ??= person(id, name)
    ledgers[id] ??= ledgers.a1
    if (labelled('Switch account')) await tap('Switch account')
    await act(async () => several.add())
    await pause()
    await signIn(people[id])
  }
  expect(names()).toHaveLength(5)
  await act(async () => several.choose())
  await pause()
  expect(labelled('Add account')).toBe(false)
})
