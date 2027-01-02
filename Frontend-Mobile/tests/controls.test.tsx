import './setup'
import { screen } from 'expo-router/testing-library'
import { File } from 'expo-file-system'
import { clock, fresh } from '@/domain/model.js'
import { withChange, type RuleChange, type Rules } from '@/domain/rules.js'
import { migrateLedger } from '@/domain/storage.js'
import { account, several } from '@/state/account'
import type { Me, Person } from '@/types'
import { find, kept, open, pause, tap, type } from './phone'

// What the super admin switches off, limits or suspends, and what the person it is about sees of it.
jest.mock('expo-sharing', () => ({ shareAsync: jest.fn(async () => {}) }))

const ledger = { ...migrateLedger(fresh('2026-12-27')), enabled: false }
const boss: Me = {
  id: 'u1',
  name: 'Kavya Menon',
  email: 'control@example.com',
  phone: '',
  role: 'Super admin',
  revision: 1,
}
const mira: Me = { id: 'u2', name: 'Mira Nair', email: 'mira@example.com', phone: '', role: 'Member', revision: 1 }
const until = '2027-01-03'
const ticket = 't'.repeat(43)
type Kept = Rules & { revision: number }

let who: Me
let rules: Record<string, Kept>
let person: Person
/** What signing in answers instead of letting Mira in. */
let refusal: { status: number; error: object } | null
let sent: { path: string; method: string; body: any }[]
let offline: boolean

const nothing = (): Kept => ({ revision: 0, off: {}, most: {}, total: {} })
function rulesAt(path: string, method: string, body: RuleChange) {
  const id = path === '/admin/rules' ? '' : 'u2'
  const now = rules[id] ?? nothing()
  if (method === 'PATCH') rules[id] = { ...withChange(now, body), revision: now.revision + 1 } as Kept
  const used = id ? { answers: 3, help: 0, reports: 1 } : { answers: 23, help: 0 }
  const people = rules.u2 ? [{ id: 'u2', ...rules.u2 }] : []
  return { ...(rules[id] ?? nothing()), used, ...(id ? {} : { people }) }
}

beforeEach(() => {
  who = boss
  rules = {}
  person = { ...mira, on: true, tint: 'n2', verified: true }
  refusal = null
  sent = []
  offline = false
  globalThis.fetch = jest.fn(async (address: string, { method = 'GET', body: text }: RequestInit = {}) => {
    if (offline) throw new TypeError('Network request failed')
    const path = address.replace('https://money.test/api/v1', '')
    const body = text ? JSON.parse(text as string) : null
    const answer = (data: unknown, status = 200) => ({ ok: status < 300, status, json: async () => data })
    const done = (data: unknown) => answer({ data, meta: { asOf: clock(), revision: 1, mark: 'l.1' } })
    if (path === '/auth/sessions') {
      who = body.email === boss.email ? boss : mira
      if (who === mira && refusal) return answer({ error: refusal.error }, refusal.status)
      return done({ me: who, token: 'secret-' + who.id })
    }
    if (method !== 'GET') sent.push({ path, method, body })
    if (path.startsWith('/bootstrap')) return done({ me: who, preferences: {}, ledger: who === mira ? ledger : null })
    if (path === '/admin/people') return done({ people: [person] })
    if (path.endsWith('/rules')) return done(rulesAt(path, method, body))
    if (path === '/admin/people/u2/stopped') {
      const { kind, ...more } = body
      const { stopped: _, ...rest } = person
      const revision = person.revision! + 1
      person = {
        ...rest,
        revision,
        on: !kind,
        ...(kind ? { stopped: { kind, since: '2026-12-27T21:30', ...more } } : {}),
      }
      return done({ person })
    }
    if (path === '/auth/stopped/backup') return done({ app: 'MoneyManager', saved: '2026-12-27', ledger })
    if (path === '/auth/stopped/review') return done({ ok: true })
    if (path === '/auth/stopped/leave')
      return body.password === 'right'
        ? done({ erasedOn: '2027-01-26' })
        : answer({ error: { code: 'REAUTH', message: 'Check your current password.' } }, 403)
    if (path === '/auth/recovery') return done({ by: 'email', wait: 60 })
    return answer({ error: { code: 'NOT_FOUND', message: 'Not here.' } }, 404)
  }) as any
})
afterEach(() => account.signOut())

const shown = (text: string | RegExp) => screen.queryAllByText(text).length > 0
const labelled = (label: string | RegExp) => screen.queryAllByLabelText(label).length > 0
const isOn = (label: string) => !!find(label).props.accessibilityState.checked
async function signIn({ email }: Me) {
  await open('/')
  await type('Email', email)
  await type('Password', 'right')
  await tap('Sign in')
  await pause(3000)
}

test('a switch for everyone: off at once, with an end, and one tap back', async () => {
  await signIn(boss)
  await tap('Controls')
  expect(screen).toHavePathname('/control/controls')
  expect(shown('Everything is on')).toBe(true)
  expect(shown('23 used today')).toBe(true)
  expect(shown('Everybody has the same. To change it for one person, open them under People.')).toBe(true)
  await tap('AI for everyone')
  expect([isOn('AI for everyone'), isOn('Reports as files for everyone')]).toEqual([false, true])
  expect(shown('AI is off for everyone')).toBe(true)
  // Its numbers mean nothing now.
  expect(labelled('All together: more')).toBe(false)
  await tap('For a week')
  expect(rules[''].off).toEqual({ ai: { until } })
  expect(shown('Off until Sunday 3 January')).toBe(true)
  await tap('Undo')
  expect(rules[''].off).toEqual({ ai: {} })
  await tap('AI for everyone')
  expect(shown('Everything is on')).toBe(true)
})

test('a number goes up with each tap, and one person can have another', async () => {
  await signIn(boss)
  await tap('Controls')
  const more = screen.getAllByLabelText('Each account: more')[0]
  expect(more).toBeTruthy()
  // The last one on the page is the one for reports.
  for (let i = 0; i < 3; i++) await tap('Each account: more')
  expect(shown('5 a week')).toBe(true)
  expect(rules[''].most).toEqual({ reports: 5 })

  await tap('People')
  await tap(/^Mira Nair, /)
  await tap(/^Limits and switches, The same as everyone/)
  expect(shown('1 of 5 used this week')).toBe(true)
  expect(labelled('Same as everyone')).toBe(false)
  await tap('Reports: less')
  await tap('AI for Mira')
  expect(rules.u2).toMatchObject({ off: { ai: {} }, most: { reports: 4 } })
  expect(shown('Off until you switch it on')).toBe(true)
  await tap('Same as everyone')
  expect(rules.u2).toMatchObject({ off: {}, most: {} })
  expect(isOn('AI for Mira')).toBe(true)
})

test('without a connection nothing pretends to be changed', async () => {
  await signIn(boss)
  await tap('Controls')
  offline = true
  await tap('AI for everyone')
  expect(isOn('AI for everyone')).toBe(true)
  expect(shown('No connection. Check your internet and try again.')).toBe(true)
})

test('suspending says for how long and why, and can be lifted', async () => {
  await signIn(boss)
  await tap('People')
  await tap(/^Mira Nair, /)
  await tap(/^Suspend or lock/)
  await type('What they read', '  Please talk to me. ')
  await tap('Suspend Mira')
  await pause(1000)
  expect(sent.at(-1)).toEqual({
    path: '/admin/people/u2/stopped',
    method: 'PUT',
    body: { kind: 'suspended', until, words: 'Please talk to me.' },
  })
  expect(shown('Suspended until 3 January')).toBe(true)
  expect(labelled(/^Suspend or lock/)).toBe(false)
  // What they wrote about it is there, and the day can be changed.
  person = {
    ...person,
    stopped: { ...person.stopped!, review: { text: 'It was my brother.', at: '2026-12-27T21:40' } },
  }
  await account.loadPeople()
  await pause()
  expect(shown('Mira wrote on 27 December')).toBe(true)
  expect(shown('It was my brother.')).toBe(true)
  await tap('Change')
  expect(find('What they read').props.value).toBe('Please talk to me.')
  await tap('Until I lift it')
  await tap('Save')
  await pause(1000)
  expect(sent.at(-1)!.body).toEqual({ kind: 'suspended', words: 'Please talk to me.' })
  await tap('Lift it')
  expect(sent.at(-1)!.body).toEqual({ kind: null })
  expect(labelled(/^Suspend or lock/)).toBe(true)
})

test('locking says when only the super admin can unlock it again', async () => {
  person = { ...person, verified: false }
  await signIn(boss)
  await tap('People')
  await tap(/^Mira Nair, /)
  await tap(/^Suspend or lock/)
  await tap('Lock')
  expect(labelled('What they read')).toBe(false)
  expect(shown(/^mira@example.com is not confirmed yet, so no code goes there/)).toBe(true)
  await tap('Lock the account of Mira')
  await pause(1000)
  expect(sent.at(-1)!.body).toEqual({ kind: 'locked' })
  expect(shown('Locked')).toBe(true)
  expect(labelled('Change')).toBe(false)
  await tap('Unlock')
  expect(sent.at(-1)!.body).toEqual({ kind: null })
})

const suspended = (more = {}) => ({
  status: 403,
  error: {
    code: 'SUSPENDED',
    message: 'This account is suspended until Sunday 3 January. Please talk to me.',
    stopped: { ticket, name: 'Mira Nair', until, words: 'Please talk to me.', entries: true, ...more },
  },
})

test('a suspended person reads why, and can still save everything', async () => {
  refusal = suspended()
  await signIn(mira)
  expect(shown('Your account is suspended')).toBe(true)
  expect(shown('Until Sunday 3 January. On that day you can sign in again.')).toBe(true)
  expect(shown('Please talk to me.')).toBe(true)
  const write = jest.spyOn(File.prototype, 'write')
  await tap('Save my records')
  const text = String(write.mock.calls.at(-1)![0])
  expect(JSON.parse(text)).toMatchObject({ app: 'MoneyManager', saved: '2026-12-27' })
  write.mockRestore()

  await tap('Ask for a review')
  await tap('Send')
  expect(shown('Enter your message.')).toBe(true)
  await type('Message', ' It was my brother. ')
  await tap('Send')
  expect(sent.at(-1)).toMatchObject({ path: '/auth/stopped/review', body: { ticket, text: 'It was my brother.' } })
  expect(shown(/^Your message is sent/)).toBe(true)
  expect(shown('You wrote: “It was my brother.”')).toBe(true)
  // Only once.
  expect(labelled('Ask for a review')).toBe(false)
  await tap('Back to sign in')
  expect(shown('Welcome back')).toBe(true)
  // Lifted in the meantime.
  refusal = null
  await type('Password', 'right')
  await tap('Sign in')
  await pause(3000)
  expect(find('Add an entry')).toBeTruthy()
})

test('deleting a suspended account leaves nothing on this phone', async () => {
  await signIn(mira)
  expect(several.get().list).toHaveLength(1)
  // The server ended it, so the phone keeps the account and asks for the password.
  account.startAgain()
  refusal = suspended({ until: undefined, words: undefined, entries: false })
  several.get().list[0].out = true
  account.signOut()
  await pause()
  await type('Email', mira.email)
  await type('Password', 'right')
  await tap('Sign in')
  await pause()
  expect(shown('Until the person who runs MoneyManager lifts it.')).toBe(true)
  expect(shown('No reason was given. You can ask for a review.')).toBe(true)
  expect(labelled('Save my records')).toBe(false)
  await tap('Delete my account')
  await type('Password', 'wrong')
  await tap('Delete my account')
  expect(shown('Check your current password.')).toBe(true)
  await type('Password', 'right')
  await tap('Delete my account')
  await pause()
  expect(shown('Welcome back')).toBe(true)
  expect(shown(/^Your account is deleted\. Until 26 January 2027/)).toBe(true)
  expect(kept('waiting:u2')).toBeNull()
  expect(several.get().list).toEqual([])
})

test('the ticket lasts half an hour, and then the password is needed again', async () => {
  refusal = suspended()
  await signIn(mira)
  const before = globalThis.fetch
  globalThis.fetch = jest.fn(async (address: string, options: RequestInit) =>
    address.includes('/auth/stopped/')
      ? {
          ok: false,
          status: 422,
          json: async () => ({ error: { code: 'TICKET', message: 'That took too long. Sign in again.' } }),
        }
      : before(address, options)
  ) as any
  await tap('Save my records')
  expect(shown('Welcome back')).toBe(true)
  expect(shown('That took too long. Sign in again.')).toBe(true)
})

test('a locked account says how its owner gets back in', async () => {
  const message =
    'This account is locked, because somebody else may have got into it. Choose “Forgot your password?”. A code goes to your email, and with a new password everything is open again.'
  refusal = { status: 403, error: { code: 'LOCKED', message } }
  await signIn(mira)
  expect(shown(message)).toBe(true)
  expect(shown('Your account is suspended')).toBe(false)
  await tap('Forgot your password?')
  await tap('Send code')
  expect(shown('Enter the code')).toBe(true)
})
