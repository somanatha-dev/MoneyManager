import './setup'
import { screen } from 'expo-router/testing-library'
import { clock, fresh } from '@/domain/model.js'
import { migrateLedger } from '@/domain/storage.js'
import { clearBackups } from '@/lib/backup'
import { account } from '@/state/account'
import type { LedgerData } from '@/types'
import { book } from './fixtures/ledger.js'
import { keep, kept, open, pause, tap, type } from './phone'

jest.mock('@/lib/backup', () => ({ ...jest.requireActual('@/lib/backup'), clearBackups: jest.fn() }))

// The app with an account. The server is only as real as these screens need.
const owner = { id: 'u1', name: 'Asha Rao', email: 'asha@example.com', phone: '', role: 'Member', revision: 1 }
const person = {
  id: 'u2',
  name: 'Ravi Nair',
  email: 'ravi@example.com',
  role: 'Member',
  on: true,
  tint: 'a',
  revision: 1,
}
let ledger: LedgerData | null
let sent: { path: string; method: string; body: any }[]
/** How far the server's clock is ahead of the phone's. */
let ahead = 0
let refuse: Record<string, { status: number; code: string; message: string }>

/** Starts today, so no earlier day is waiting to be checked. */
const blank = () => migrateLedger(fresh('2026-12-27'))

beforeEach(() => {
  owner.role = 'Member'
  ledger = blank()
  sent = []
  refuse = {}
  ahead = 0
  globalThis.fetch = jest.fn(async (url: string, { method, body: text }: RequestInit) => {
    const path = url.replace('https://money.test/api/v1', '')
    const body = text ? JSON.parse(text as string) : null
    const meta = { asOf: clock(Date.now() + ahead), revision: 1 + sent.length, mark: 'l.' + sent.length }
    const answer = (data: unknown, status = 200) => ({ ok: status < 300, status, json: async () => data })
    const problem = refuse[path]
    if (problem) return answer({ error: problem }, problem.status)
    if (path === '/auth/sessions') {
      if (body.password === 'right') return answer({ data: { me: owner, token: 'secret' }, meta })
      return answer({ error: { code: 'SIGN_IN', message: 'Email or password is incorrect.' } }, 401)
    }
    if (path.startsWith('/bootstrap')) return answer({ data: { me: owner, preferences: {}, ledger }, meta })
    if (path === '/admin/people' && method === 'GET') return answer({ data: { people: [person] }, meta })
    // This one has no assistant and no switches yet. The rest of the app does not need them.
    if (path === '/assistant' || path.endsWith('/rules'))
      return answer({ error: { code: 'NOT_FOUND', message: 'Not here.' } }, 404)
    if (path !== '/auth/session') sent.push({ path, method: method!, body })
    if (path === '/admin/people/u2/stopped')
      return answer({
        data: { person: { ...person, on: false, stopped: { ...body, since: clock() }, revision: 2 } },
        meta,
      })
    if (path === '/ledger') return answer({ data: { ledger }, meta })
    if (path === '/imports/validate') {
      ledger = body.ledger
      return answer({ data: { importId: 'i1' }, meta })
    }
    if (path === '/imports/i1/commit') return answer({ data: { ledger }, meta: { ...meta, operation: 'o1' } })
    return answer({ data: {}, meta })
  }) as any
})
// All tests are one phone, so whoever is signed in leaves first.
afterEach(() => account.signOut())

async function signIn(password = 'right') {
  await type('Email', owner.email)
  await type('Password', password)
  await tap('Sign in')
}

test('the first screen asks for an email and a password', async () => {
  await open('/')
  expect(screen.getAllByText('Welcome back')).toHaveLength(1)
  await tap('Sign in')
  expect(screen.getAllByText('Enter your full email address.')).toHaveLength(1)
  await type('Email', owner.email)
  await tap('Sign in')
  expect(screen.getAllByText('Enter your password.')).toHaveLength(1)
  await signIn('wrong')
  expect(screen.getAllByText('Email or password is incorrect.')).toHaveLength(1)
  await signIn()
  expect(screen.queryAllByText('Welcome back')).toHaveLength(0)
  expect(screen).toHavePathname('/')
})

test('an entry is on screen at once and goes to the server', async () => {
  await open('/')
  await signIn()
  await tap('Add an entry')
  await tap('4')
  await tap('5')
  await tap('Dining')
  await tap('Save')
  expect(sent).toMatchObject([
    { path: '/entries', method: 'POST', body: { amount: 4500, cat: 'food', type: 'expense' } },
  ])
  expect(screen.getAllByText('Dining, ₹45').length).toBeGreaterThan(0)
  await tap('Undo')
  expect(sent[1].path).toMatch(/^\/operations\/.+\/undo$/)
  expect(kept('waiting:u1')).toEqual([])
})

test('a phone with a wrong clock follows the server', async () => {
  ahead = 26 * 3600_000
  await open('/')
  await signIn()
  await pause(11_000)
  // The phone says Sunday the 27th.
  await tap('Add an entry')
  await tap('4')
  await tap('Dining')
  await tap('Save')
  expect(sent[0].body.date).toBe('2026-12-28')
})

test('someone new starts with their own numbers', async () => {
  ledger = null
  await open('/')
  await signIn()
  expect(screen.getAllByText('Start with your numbers').length).toBeGreaterThan(0)
  await pause()
  ledger = blank()
  await type('Money you have now', '5000')
  await tap('Start')
  expect(sent).toMatchObject([{ path: '/ledger', method: 'POST', body: { opening: { opening: 500000 } } }])
  expect(screen.queryAllByText('Start with your numbers')).toHaveLength(0)
})

test('with ₹100 left until payday, the limit is not money they have', async () => {
  ledger = null
  await open('/')
  await signIn()
  await pause()
  const plans = [{ since: '2026-12', budget: 2000000, fixed: 0 }]
  const rates = [{ since: '2026-12', salary: 3000000, payday: 1 }]
  ledger = { ...blank(), opening: 10000, included: '2026-12', plans, rates }
  await type('Money you have now', '100')
  await type('Monthly salary', '30000')
  await type('Monthly spending limit', '20000')
  await tap('Start')
  // Payday was the 1st, so this month's salary is in what is left, without a word from them.
  expect(sent[0].body.opening).toMatchObject({ opening: 10000, included: '2026-12' })
  // Four days, or five while the 27th is not over yet.
  expect(screen.getAllByText(/^₹2[05]$/).length).toBeGreaterThan(0)
  expect(screen.getAllByText('a day until payday').length).toBeGreaterThan(0)
  await tap('How it works')
  expect(screen.getAllByText('Yours until payday').length).toBeGreaterThan(0)
})

test('a new account is empty: no entry, no bill and no amount that they did not type', async () => {
  ledger = null
  await open('/')
  await signIn()
  expect(screen.getAllByText('Start with your numbers').length).toBeGreaterThan(0)
  await pause()
  ledger = blank()
  await tap('Fill this in later')
  expect(sent).toMatchObject([{ path: '/ledger', body: { opening: { opening: 0 } } }])
  expect(account.get().db).toMatchObject({ rows: [], bills: [], rates: [], plans: [], goals: [], opening: 0 })
  expect(screen.getAllByText('Three numbers and you’re set').length).toBeGreaterThan(0)
  for (const page of ['Home', 'Activity', 'Plan', 'Reports']) {
    await tap(page)
    await pause(1500)
    expect(screen.queryAllByText(/₹[1-9]/)).toHaveLength(0)
    expect(screen.queryAllByText(/[Ss]ample|[Dd]emo\b/)).toHaveLength(0)
  }
})

test('nothing made-up is left on a phone that had it', async () => {
  for (const name of ['demo', 'accounts', 'workspace']) keep(name, 'demo')
  await open('/')
  for (const name of ['demo', 'accounts', 'workspace']) expect(kept(name)).toBeNull()
  expect(screen.getAllByText('Welcome back')).toHaveLength(1)
  expect(screen.queryAllByText(/[Ss]ample/)).toHaveLength(0)
})

test('entries from before there were accounts stay on the phone, and can be brought in', async () => {
  const own = migrateLedger(book())
  keep('personal', own)
  await open('/')
  expect(screen.getAllByText(/^The entries that are only on this phone are still here/)).toHaveLength(1)
  await signIn()
  await tap('Your profile')
  await tap(/^Backup/)
  await tap('Bring in what is on this phone')
  expect(sent).toEqual([])
  await tap('Replace')
  expect(sent.map(({ path }) => path)).toEqual(['/imports/validate', '/imports/i1/commit'])
  expect(sent[0].body.ledger.rows).toHaveLength(own.rows.length)
  expect(account.get().db!.rows).toHaveLength(own.rows.length)
  expect(kept('personal')).toEqual(own)
})

test('an account can be emptied, after a warning', async () => {
  ledger = migrateLedger({ ...book(), enabled: false })
  await open('/profile')
  await signIn()
  await tap(/^Backup/)
  await tap('Erase everything and start again')
  expect(screen.getAllByText(/^This erases your \d+ entries/)).toHaveLength(1)
  expect(sent).toEqual([])
  await tap('Erase everything')
  expect(sent[0]).toMatchObject({ path: '/imports/validate', body: { ledger: { rows: [], opening: 0 } } })
  expect(account.get().db!.rows).toEqual([])
  expect(screen.getAllByText('Everything is erased. You start from nothing.')).toHaveLength(1)
  await tap('Undo')
  expect(sent.at(-1)!.path).toMatch(/^\/operations\/.+\/undo$/)
})

test('after the server refused a change, the next one can be saved', async () => {
  await open('/')
  await signIn()
  refuse['/entries'] = { status: 409, code: 'LEDGER_CONFLICT', message: 'Not that amount.' }
  for (const digit of ['4', '7']) {
    await tap('Add an entry')
    await tap(digit)
    await tap('Dining')
    await tap('Save')
    if (digit === '4') expect(screen.getAllByText(/Not that amount\./).length).toBeGreaterThan(0)
    refuse = {}
  }
  expect(sent).toMatchObject([{ path: '/entries', body: { amount: 700 } }])
})

test('the super admin suspends somebody, and confirms who they are when asked', async () => {
  owner.role = 'Super admin'
  await open('/people')
  await signIn()
  await open('/people')
  refuse['/admin/people/u2/stopped'] = { status: 403, code: 'REAUTH', message: 'Sign in again for this action.' }
  await tap(/^Ravi Nair, /)
  await tap(/^Suspend or lock/)
  await tap('Suspend Ravi')
  expect(screen.getAllByText('Confirm it’s you').length).toBeGreaterThan(0)
  refuse = {}
  await type('Password', 'right')
  await tap('Continue')
  expect(sent).toMatchObject([
    { path: '/auth/confirm', method: 'POST', body: { password: 'right' } },
    { path: '/admin/people/u2/stopped', method: 'PUT', body: { kind: 'suspended', words: '' } },
  ])
  await pause(1000)
  expect(screen.getAllByText(/^Suspended until/).length).toBeGreaterThan(0)
})

test('when someone else ends the access, the ledger and the files made for sharing go from this phone', async () => {
  await open('/profile')
  await signIn()
  // The copy is written a little later.
  await pause(3000)
  expect(kept('account:u1')).not.toBeNull()
  jest.mocked(clearBackups).mockClear()
  globalThis.fetch = jest.fn(async () => {
    const error = { code: 'SIGN_IN', message: 'Sign in again.' }
    return { ok: false, status: 401, json: async () => ({ error }) }
  }) as any
  await tap('Nightly review')
  expect(screen.getAllByText('Welcome back')).toHaveLength(1)
  expect(kept('account:u1')).toBeNull()
  expect(clearBackups).toHaveBeenCalledTimes(1)
})

test('without a connection it says so, and tells what would be lost', async () => {
  await open('/profile')
  await signIn()
  globalThis.fetch = jest.fn(async () => {
    throw new TypeError('Network request failed')
  }) as any
  await tap('Nightly review')
  await pause()
  expect(kept('waiting:u1')).toHaveLength(1)
  await tap('Sign out')
  expect(screen.getAllByText(/^One change has not been sent yet/).length).toBeGreaterThan(0)
  await tap('Sign out')
  expect(screen.getAllByText('Welcome back')).toHaveLength(1)
  expect(kept('account:u1')).toBeNull()
})
