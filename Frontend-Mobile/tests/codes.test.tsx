import './setup'
import { screen } from 'expo-router/testing-library'
import { clock, fresh } from '@/domain/model.js'
import { migrateLedger } from '@/domain/storage.js'
import { deviceSafe } from '@/lib/secret'
import { account } from '@/state/account'
import { open, pause, tap, type } from './phone'

// A code by email when this phone is new, from the phone's side. The server's own rules are tested there.
const key = (letter: string) => letter.repeat(43)
const me = { id: 'u1', name: 'Asha Rao', email: 'asha@example.com', phone: '', role: 'Super admin', revision: 1 }
const step = { step: 'code', ticket: key('t'), to: 'a•••@example.com', wait: 60, spare: true }

let sent: { path: string; method: string; body: any }[]
let first: any
let refuse: Record<string, { status: number; code: string; message: string }>
beforeEach(() => {
  sent = []
  first = step
  refuse = {}
  deviceSafe.remove()
  globalThis.fetch = jest.fn(async (address: string, { method = 'GET', body }: any) => {
    const path = address.replace('https://money.test/api/v1', '')
    if (method !== 'GET') sent.push({ path, method, body: body && JSON.parse(body) })
    const reply = (data: object, status = 200) => ({ ok: status < 300, status, json: async () => data })
    const done = (data: unknown, status = 200) =>
      reply({ data, meta: { asOf: clock(), revision: 1, mark: 'l.1' } }, status)
    const problem = refuse[path]
    if (problem) return reply({ error: problem }, problem.status)
    const inside = { me, token: 'secret', device: key('n') }
    if (path === '/auth/sessions') return first ? done(first, 202) : done(inside, 201)
    if (path === '/auth/sessions/code') return done(inside, 201)
    if (path === '/auth/sessions/code/again') return done({ to: step.to, wait: 60 }, 202)
    if (path === '/auth/recovery') return done({ by: 'email', wait: 60 }, 202)
    if (path === '/auth/recovery/check') return done({ token: key('r') })
    if (path === '/auth/recovery/complete') return done({ ok: true, device: key('d') })
    if (path === '/auth/confirm') return done({ ok: true })
    if (path === '/me/recovery-codes')
      return method === 'GET'
        ? done({ left: 3 })
        : done({ codes: Array.from({ length: 10 }, (_, i) => `AAAA-BBBB-CCCC-DD${20 + i}`) }, 201)
    if (path === '/admin/people') return done({ people: [] })
    if (path === '/admin/reports') return done({ reports: [] })
    if (path.startsWith('/bootstrap'))
      return done({ me, preferences: {}, ledger: { ...migrateLedger(fresh('2026-12-27')), enabled: false } })
    return reply({ error: { code: 'NO', message: 'Not here.' } }, 404)
  }) as any
})
afterEach(() => account.signOut())

const says = (text: string | RegExp) => expect(screen.queryAllByText(text).length).toBeGreaterThan(0)
const saysNot = (text: string | RegExp) => expect(screen.queryAllByText(text)).toHaveLength(0)
const bodyOf = (path: string) => sent.findLast((item) => item.path === path)?.body
async function signIn() {
  await open('/profile')
  await type('Email', me.email)
  await type('Password', 'right')
  await tap('Sign in')
}

test('a new phone asks for the code, and is a known one afterwards', async () => {
  await signIn()
  says('Enter the code')
  says(/^It is on its way to a•••@example\.com and works for 10 minutes/)
  expect(account.get().me).toBeNull()
  refuse['/auth/sessions/code'] = { status: 422, code: 'CODE', message: 'That code is wrong or too old.' }
  await type('Code', '111111')
  await pause()
  says('That code is wrong or too old.')
  refuse = {}
  // The last digit is as good as the button.
  await type('Code', '12a3456')
  await pause(2500)
  expect(bodyOf('/auth/sessions/code')).toEqual({
    ticket: key('t'),
    code: '123456',
    device: { name: expect.any(String) },
  })
  expect(account.get().me?.id).toBe('u1')
  // One for each account, so nothing shows that several are on the same phone.
  expect(JSON.parse(deviceSafe.read()!)).toEqual({ 'asha@example.com': key('n') })
  saysNot('Enter the code')
})

test('a new code after a minute, and the password again after ten', async () => {
  await signIn()
  says('Send a new code in 60 s')
  await pause(61_000)
  await tap('Send a new code')
  expect(bodyOf('/auth/sessions/code/again')).toEqual({ ticket: key('t') })
  says(/^Send a new code in \d+ s$/)
  refuse['/auth/sessions/code'] = { status: 422, code: 'TICKET', message: 'That took too long. Sign in again.' }
  await type('Code', '123456')
  await pause()
  says('Welcome back')
  says('That took too long. Sign in again.')
})

test('without an email, a code from paper opens the account', async () => {
  first = { ...step, wait: 0, problem: 'mail' }
  await signIn()
  says('The email could not be sent just now. Try again in a few minutes.')
  saysNot(/^It is on its way/)
  await tap('Use a recovery code')
  await type('Recovery code', 'abcd efgh jklm npqr')
  await tap('Continue')
  await pause(2500)
  expect(bodyOf('/auth/sessions/code').code).toBe('abcd efgh jklm npqr')
  expect(account.get().me?.id).toBe('u1')
})

test('whoever has none on paper is not offered that', async () => {
  first = { ...step, spare: false }
  await signIn()
  saysNot('Use a recovery code')
  await tap('Back to sign in')
  says('Welcome back')
})

test('after a forgotten password one code is enough', async () => {
  await open('/profile')
  await tap('Forgot your password?')
  await type('Email', me.email)
  await tap('Send code')
  await type('Code', '654321')
  await pause()
  await type('Password', 'a-new-password')
  // The server knows this phone by the key that came with the new password.
  first = null
  await tap('Change password')
  await pause(2500)
  expect(bodyOf('/auth/recovery/complete')).toEqual({
    token: key('r'),
    password: 'a-new-password',
    device: { name: expect.any(String) },
  })
  expect(bodyOf('/auth/sessions').device.key).toBe(key('d'))
  expect(account.get().me?.id).toBe('u1')
})

test('ten new codes for paper, after the password', async () => {
  first = null
  await signIn()
  await pause(2500)
  await tap(/^Recovery codes/)
  says('3 of them are left.')
  refuse['/me/recovery-codes'] = { status: 403, code: 'REAUTH', message: 'Confirm your password.' }
  await tap('Make ten new codes')
  says('Confirm it’s you')
  await type('Password', 'right')
  refuse = {}
  await tap('Continue')
  // It is no new sign-in, so nobody needs a code for it.
  expect(sent.filter(({ path }) => path === '/auth/sessions')).toHaveLength(1)
  expect(bodyOf('/auth/confirm')).toEqual({ password: 'right' })
  await pause()
  says('AAAA-BBBB-CCCC-DD20')
  says('AAAA-BBBB-CCCC-DD29')
  await tap('I have them on paper')
  await pause()
  saysNot('AAAA-BBBB-CCCC-DD20')
})
