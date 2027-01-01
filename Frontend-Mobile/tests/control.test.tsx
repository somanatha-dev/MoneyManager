import './setup'
import { screen } from 'expo-router/testing-library'
import { clock, fresh } from '@/domain/model.js'
import { migrateLedger } from '@/domain/storage.js'
import { account } from '@/state/account'
import type { Me } from '@/types'
import { find, open, pause, tap, type } from './phone'

// The control centre: what opens for the account that runs MoneyManager. It has no money in it, and everybody else never
// sees these pages.
const ledger = { ...migrateLedger(fresh('2026-12-27')), enabled: false }
const boss: Me = {
  id: 'u1',
  name: 'Kavya Menon',
  email: 'control@example.com',
  phone: '',
  role: 'Super admin',
  revision: 1,
}
const ravi: Me = { id: 'u2', name: 'Ravi Nair', email: 'ravi@example.com', phone: '', role: 'Member', revision: 1 }
const server = {
  ...{ version: '0123456789', started: '2026-12-26T09:30', email: 'failing', codes: 'email', codesFor: 'everyone' },
  ...{ ai: { ready: true, reason: '' }, app: '3.0.0 (20)' },
}
const person = { ...ravi, on: true, tint: 'n2', verified: true }
let who: Me
/** Accounts with money. */
let withMoney: string[]
let asked: string[]
let offline: boolean

beforeEach(() => {
  who = boss
  withMoney = ['u2']
  asked = []
  offline = false
  globalThis.fetch = jest.fn(async (address: string, { method = 'GET', body }: RequestInit = {}) => {
    if (offline) throw new TypeError('Network request failed')
    const path = address.replace('https://money.test/api/v1', '')
    const answer = (data: unknown, status = 200) => ({ ok: status < 300, status, json: async () => data })
    const done = (data: unknown) => answer({ data, meta: { asOf: clock(), revision: 1, mark: 'l.1' } })
    const refused = (code: string) => answer({ error: { code, message: 'No.' } }, 403)
    if (path === '/auth/sessions') {
      who = JSON.parse(body as string).email === boss.email ? boss : ravi
      return done({ me: who, token: 'secret-' + who.id })
    }
    asked.push(method + ' ' + path.split('?')[0])
    const isBoss = who.role === 'Super admin'
    const hasMoney = withMoney.includes(who.id)
    if (path.startsWith('/bootstrap')) return done({ me: who, preferences: {}, ledger: hasMoney ? ledger : null })
    if (path.startsWith('/admin') && !isBoss) return refused('ADMIN_ONLY')
    if (path === '/admin/people') return done({ people: [person] })
    if (path === '/admin/server') return done(server)
    if (path === '/admin/reports') return done({ reports: [], space: { used: 5 << 20, most: 512 << 20 } })
    if (path.startsWith('/auth') || path.startsWith('/me')) return done({ devices: [] })
    if (!hasMoney) return refused('CONTROL')
    return answer({ error: { code: 'NOT_FOUND', message: 'Not here.' } }, 404)
  }) as any
})
afterEach(() => account.signOut())

const shown = (text: string | RegExp) => screen.queryAllByText(text).length > 0
const labelled = (label: string | RegExp) => screen.queryAllByLabelText(label).length > 0
async function signIn({ email }: Me) {
  await type('Email', email)
  await type('Password', 'right')
  await tap('Sign in')
  await pause(3000)
}
const aboutMoney = /^(?:Home|Activity|Plan|Reports|Add an entry|Ask|Hide amounts|Start with your numbers)$/

test('the account that runs MoneyManager opens the control centre, and never asks for money', async () => {
  await open('/')
  await signIn(boss)
  expect(screen).toHavePathname('/control')
  expect(shown('Control centre')).toBe(true)
  expect(shown('1 can sign in')).toBe(true)
  expect(labelled('Ravi Nair can sign in')).toBe(true)
  expect(labelled(aboutMoney)).toBe(false)
  // It is after the time of the nightly review, and nothing asks for the first numbers either.
  expect(shown(/₹|nightly|starting/i)).toBe(false)

  await tap('Health')
  expect(screen).toHavePathname('/control/health')
  expect(shown('No emails can be sent')).toBe(true)
  expect(shown('0123456, running since 26 December, 9:30 am')).toBe(true)
  expect(shown('5.0 of 512 MB used')).toBe(true)
  expect(shown('Nothing has gone wrong so far.')).toBe(true)

  await tap('You')
  expect(shown('Kavya Menon, the one super admin')).toBe(true)
  expect(shown(/^There is no money in this account/)).toBe(true)
  for (const name of ['Recovery codes', 'App lock', 'Appearance', 'Your devices']) expect(shown(name)).toBe(true)
  for (const name of ['Payday', 'Starting plan', 'Assistant', 'Delete my account', 'Hide ₹', 'Nightly review'])
    expect(shown(name)).toBe(false)
  const about = asked.filter((path) => !/ \/(?:bootstrap|auth|me|admin|app)\b/.test(path))
  expect(about.filter((path) => path !== 'GET /assistant')).toEqual([])
})

test('no address leads from one side to the other', async () => {
  await open('/')
  await signIn(boss)
  for (const address of ['/', '/plan', '/plan/bills', '/profile', '/people', '/ask']) {
    await open(address)
    expect([address, shown('Control centre'), labelled(aboutMoney)]).toEqual([address, true, false])
  }
  account.signOut()
  await pause()
  await open('/')
  await signIn(ravi)
  for (const address of ['/control', '/control/health', '/control/you']) {
    await open(address)
    expect([address, shown('Control centre'), shown('Right now')]).toEqual([address, false, false])
  }
})

test('one after the other on the same phone, each sees only their own side', async () => {
  await open('/')
  await signIn(ravi)
  expect(labelled('Add an entry')).toBe(true)
  await open('/profile')
  await tap('Sign out')
  await tap('Sign out')
  await signIn(boss)
  expect(shown('Control centre')).toBe(true)
  expect(labelled(aboutMoney)).toBe(false)
  await tap('You')
  await tap('Sign out')
  await tap('Sign out')
  await signIn(ravi)
  expect(shown('Control centre')).toBe(false)
  expect(find('Add an entry')).toBeTruthy()
})

test('without a connection it opens as it was', async () => {
  await open('/')
  await signIn(boss)
  offline = true
  await account.sync(true)
  await pause()
  expect(shown('Control centre')).toBe(true)
  expect(shown('Not connected. This is how it was the last time.')).toBe(true)
  expect(labelled('Ravi Nair can sign in')).toBe(true)
})

test('one account for both goes on as before, until the two are apart', async () => {
  withMoney = ['u1', 'u2']
  await open('/')
  await signIn(boss)
  expect(find('Add an entry')).toBeTruthy()
  expect(shown('Control centre')).toBe(false)
  await open('/profile')
  expect(shown('One account for two things')).toBe(true)
  expect(shown(/^npm\.cmd run superadmin/)).toBe(true)
  expect(shown('Error reports')).toBe(true)
  await open('/people')
  expect(labelled('Ravi Nair can sign in')).toBe(true)

  // The command on the computer has made another account for that.
  who = { ...boss, role: 'Member', revision: 2 }
  await account.sync(true)
  await pause()
  expect(screen).toHavePathname('/profile')
  expect(shown('One account for two things')).toBe(false)
  expect(shown('Error reports')).toBe(false)
  expect(account.get().db).not.toBeNull()
  expect(account.get().people).toEqual([])
})
