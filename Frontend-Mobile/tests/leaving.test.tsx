import './setup'
import { screen } from 'expo-router/testing-library'
import { clock, fresh } from '@/domain/model.js'
import { migrateLedger } from '@/domain/storage.js'
import { deviceSafe } from '@/lib/secret'
import { account } from '@/state/account'
import { lock } from '@/state/lock'
import { find, kept, open, pause, tap, type } from './phone'

// Deleting one's own account, from the phone's side. The server's own rules are tested there.
let me: any
let needsCode: boolean
let sent: any[]
beforeEach(() => {
  me = { id: 'u1', name: 'Asha Rao', email: 'asha@example.com', phone: '', role: 'Member', revision: 1 }
  needsCode = false
  sent = []
  deviceSafe.remove()
  globalThis.fetch = jest.fn(async (address: string, { method = 'GET', body }: any) => {
    const path = address.replace('https://money.test/api/v1', '')
    const reply = (data: object, status = 200) => ({ ok: status < 300, status, json: async () => data })
    const done = (data: unknown, status = 200) =>
      reply({ data, meta: { asOf: clock(), revision: 1, mark: 'l.1' } }, status)
    const no = (code: string, message: string, status: number) => reply({ error: { code, message } }, status)
    if (path === '/auth/sessions') return done({ me, token: 'secret', device: 'n'.repeat(43) }, 201)
    if (path === '/me' && method === 'DELETE') {
      const said = JSON.parse(body)
      sent.push(said)
      if (said.password !== 'right') return no('REAUTH', 'Check your current password.', 403)
      if (needsCode && !said.code) return done({ step: 'code', to: 'a•••@example.com', wait: 60 }, 202)
      if (said.code === '111111') return no('CODE', 'That code is wrong or too old.', 422)
      return done({ erasedOn: '2027-01-30' })
    }
    if (path === '/admin/people') return done({ people: [] })
    if (path === '/admin/reports') return done({ reports: [] })
    if (path === '/me/recovery-codes') return done({ left: 3 })
    if (path.startsWith('/bootstrap'))
      return done({ me, preferences: {}, ledger: { ...migrateLedger(fresh('2026-12-27')), enabled: false } })
    return no('NO', 'Not here.', 404)
  }) as any
})
afterEach(() => {
  account.signOut()
  lock.turnOff()
})

const says = (text: string | RegExp) => expect(screen.queryAllByText(text).length).toBeGreaterThan(0)
const saysNot = (text: string | RegExp) => expect(screen.queryAllByText(text)).toHaveLength(0)
async function openIt() {
  await open('/profile')
  await type('Email', me.email)
  await type('Password', 'right')
  await tap('Sign in')
  await tap(/^Delete my account/)
}

test('says what happens, takes the password, and leaves nothing behind', async () => {
  await openIt()
  says(/signed out everywhere at once/)
  says(/For 30 days the person who runs MoneyManager can bring everything back/)
  says(/still hold a copy for up to a year/)
  says('Save a backup first')
  await lock.turnOn({ who: 'u1', kind: 'digits', words: '274951', finger: false })
  await pause()
  expect(find('Delete my account').props.accessibilityState?.disabled).toBe(true)

  await type('Password', 'wrong')
  await tap('Delete my account')
  says('Check your current password.')
  expect(account.get().me?.id).toBe('u1')
  await type('Password', 'right')
  await tap('Delete my account')
  await pause()
  expect(sent).toEqual([{ password: 'wrong' }, { password: 'right' }])
  says('Welcome back')
  says('Your account is deleted. Until 30 January 2027 it can still be brought back.')
  expect(account.get().me).toBeNull()
  expect(lock.get().kept).toBeNull()
  expect([kept('owner'), kept('account:u1'), kept('waiting:u1')]).toEqual([null, null, null])
  expect(find('Email').props.value).toBe('')

  // Somebody else signs in, and nothing of this page is left.
  me = { ...me, id: 'u2', name: 'Ravi', email: 'ravi@example.com' }
  await type('Email', me.email)
  await type('Password', 'right')
  await tap('Sign in')
  saysNot(/signed out everywhere at once/)
  saysNot(/Your account is deleted/)
})

test('with a code: it has to be right, and the last digit alone deletes nothing', async () => {
  needsCode = true
  await openIt()
  await type('Password', 'right')
  await tap('Delete my account')
  says(/^The code is on its way to a•••@example\.com/)
  await type('Code', '111111')
  await pause()
  expect(sent).toHaveLength(1)
  await tap('Delete my account')
  says('That code is wrong or too old.')
  expect(account.get().me?.id).toBe('u1')
  says(/^Send a new code in \d+ s$/)
  await pause(61_000)
  await tap('Send a new code')
  expect(sent.at(-1)).toEqual({ password: 'right' })
  await type('Code', '123456')
  await tap('Delete my account')
  await pause()
  expect(sent.at(-1)).toEqual({ password: 'right', code: '123456' })
  says(/^Your account is deleted\./)
})

test('the super admin reads how to hand that over first', async () => {
  me.role = 'Super admin'
  await openIt()
  says(/^MoneyManager always needs a super admin/)
  expect(screen.queryAllByLabelText('Password')).toHaveLength(0)
  saysNot('Save a backup first')
})
