import './setup'
import { act, screen } from 'expo-router/testing-library'
import { clock, fresh } from '@/domain/model.js'
import { migrateLedger } from '@/domain/storage.js'
import { account } from '@/state/account'
import type { Me, Moving, Person, Role } from '@/types'
import { open, pause, tap, type } from './phone'

// Accounts: a forgotten password, a password from an admin, and what each role can do with other people. The real
// server has its own tests. This one only remembers what it is told.
let me: Me
let people: Person[]
let password: string
let sent: { path: string; method: string; body: any }[]
let refuse: Record<string, { status: number; code: string; message: string }>
/** How codes are sent. */
let by: 'email' | 'mobile'
const ledger = migrateLedger(fresh('2026-12-27'))

const someone = (id: string, name: string, role: Role): Person => ({
  ...{ id, name, role, email: name.split(' ')[0].toLowerCase() + '@example.com', phone: '9876543210' },
  ...{ on: true, tint: 'violet', revision: 1 },
})

/** What the server does with one person, as far as these screens can tell. */
function manage(path: string, method: string, body: any) {
  const [, , , id, what] = path.split('/')
  if (!id) {
    const made = { ...someone('new', body.name, body.role), email: body.email, phone: body.phone, invited: true }
    people = [...people, made]
    return { person: made, password: body.password ?? 'maple-river-4821' }
  }
  const person = people.find((item) => item.id === id)!
  const next = { ...person, revision: person.revision! + 1 }
  if (what === 'history')
    return { events: [{ id: 'e1', by: '', name: person.name, action: 'create', at: '2026-12-26T09:30:00+05:30' }] }
  if (what === 'access' || what === 'role') Object.assign(next, body)
  if (what === 'password') next.temporary = true
  if (what === 'address') {
    if (method === 'PUT') next.moving = { email: body.email, from: '2026-12-30T21:54' }
    else delete next.moving
  }
  if (what === 'restore') delete next.erasedOn
  if (!what && method === 'PATCH') {
    const { email = person.email, ...rest } = body
    Object.assign(next, rest)
    // Only the owner of an account that is in use can change where its codes go.
    if (email !== person.email) next.moving = { email, from: '2026-12-30T21:54' }
  }
  if (!what && method === 'DELETE') next.erasedOn = '2027-01-26'
  people = people.map((item) => (item.id === id ? next : item))
  return { person: next, ...(what === 'password' ? { password: body.password ?? 'coral-temple-2502' } : {}) }
}

beforeEach(() => {
  me = { id: 'u1', name: 'Asha Rao', email: 'asha@example.com', phone: '9000000001', role: 'Super admin', revision: 1 }
  people = [someone('u2', 'Bela Shah', 'Admin'), someone('u3', 'Ravi Nair', 'Member')]
  password = 'right'
  sent = []
  refuse = {}
  by = 'email'
  globalThis.fetch = jest.fn(async (url: string, { method = 'GET', body: text }: RequestInit) => {
    const path = url.replace('https://money.test/api/v1', '')
    const body = text ? JSON.parse(text as string) : null
    const answer = (data: unknown, status = 200) => ({ ok: status < 300, status, json: async () => data })
    const done = (data: unknown) => answer({ data, meta: { asOf: clock(), revision: 1, mark: 'l.1' } })
    const problem = refuse[path]
    if (problem) return answer({ error: problem }, problem.status)
    if (path === '/auth/sessions') {
      if (body.password === password) return done({ me, token: 'secret' })
      return answer({ error: { code: 'SIGN_IN', message: 'Email or password is incorrect.' } }, 401)
    }
    if (path === '/auth/session') return done({})
    if (me.temporary && path !== '/me/first-password')
      return answer({ error: { code: 'NEW_PASSWORD', message: 'Choose your own password first.' } }, 403)
    if (path.startsWith('/bootstrap')) return done({ me, preferences: {}, ledger })
    if (path === '/admin/people' && method === 'GET')
      return me.role === 'Member' ? answer({ error: { code: 'FORBIDDEN', message: 'No.' } }, 403) : done({ people })
    if (path === '/assistant') return answer({ error: { code: 'NOT_FOUND', message: 'Not here.' } }, 404)
    sent.push({ path, method, body })
    if (path === '/auth/recovery') return done({ by, wait: 60 })
    if (path === '/auth/recovery/check')
      return body.code === '123456'
        ? done({ token: 'one-time' })
        : answer({ error: { code: 'CODE', message: 'That code is wrong or too old.' } }, 400)
    if (path === '/auth/recovery/complete') password = body.password
    if (path === '/me/first-password') {
      me = { ...me, temporary: false }
      return done({ me })
    }
    if (path === '/me/address') {
      const { moving, ...rest } = me
      me = body.agree ? { ...rest, email: moving!.email, verified: true } : rest
      return done(me)
    }
    if (path === '/me/history') return done({ events: [{ id: 'e3', action: 'address', at: '2026-12-26T09:30' }] })
    if (path === '/admin/history')
      return done({ events: [{ id: 'e2', by: 'Bela Shah', name: 'Ravi Nair', action: 'reset', at: clock() }] })
    if (path.startsWith('/admin/people')) return done(manage(path, method, body))
    return done({})
  }) as any
})
afterEach(() => account.signOut())

async function signIn(secret = password) {
  await type('Email', me.email)
  await type('Password', secret)
  await tap('Sign in')
}
async function openPeople() {
  await open('/')
  await signIn()
  await open('/people')
}
const shown = (text: string | RegExp) => screen.queryAllByText(text).length > 0

test('a forgotten password is replaced with a code, and leads straight into the app', async () => {
  await open('/')
  await type('Email', me.email)
  await tap('Forgot your password?')
  expect(shown('We send a code to the email address in your account, if you have confirmed it.')).toBe(true)
  // The address was typed already.
  await tap('Send code')
  expect(sent).toMatchObject([{ path: '/auth/recovery', body: { email: me.email } }])
  expect(shown(/^If asha@example.com has an account, .* to its email address\. .* the spam folder too/)).toBe(true)
  expect(shown(/^Send a new code in \d+ s$/)).toBe(true)
  // The sixth digit is as good as the button.
  await type('Code', '65 43 21')
  expect(shown('That code is wrong or too old.')).toBe(true)
  await type('Code', '123456')
  expect(shown('Choose a new password')).toBe(true)
  await type('Password', 'short')
  await tap('Change password')
  expect(shown('You will be signed out everywhere else.')).toBe(true)
  expect(sent.some(({ path }) => path === '/auth/recovery/complete')).toBe(false)
  await type('Password', 'only-mine-now')
  await tap('Change password')
  expect(sent.at(-1)).toMatchObject({ body: { token: 'one-time', password: 'only-mine-now' } })
  expect(account.get().me?.id).toBe('u1')
  expect(shown('Welcome back')).toBe(false)
})

test('a server that sends text messages is believed too', async () => {
  by = 'mobile'
  await open('/')
  await type('Email', me.email)
  await tap('Forgot your password?')
  await tap('Send code')
  expect(shown(/^If asha@example.com has an account, .* to its mobile number\. .* Ask your admin/)).toBe(true)
})

test('an address that is not confirmed yet can be confirmed from the phone', async () => {
  me = { ...me, verified: false }
  await open('/')
  await signIn()
  await open('/profile')
  expect(shown('Email, not confirmed yet')).toBe(true)
  await tap(/^Confirm your email/)
  await tap('Send the link')
  expect(shown('Enter your password.')).toBe(true)
  refuse['/me/email-verifications'] = { status: 403, code: 'REAUTH', message: 'Check your current password.' }
  await type('Current password', 'wrong')
  await tap('Send the link')
  expect(shown('Check your current password.')).toBe(true)
  refuse = {}
  await type('Current password', 'right')
  await tap('Send the link')
  expect(sent.at(-1)).toMatchObject({
    path: '/me/email-verifications',
    method: 'POST',
    body: { email: me.email, currentPassword: 'right' },
  })
  expect(shown(/^The link is on its way to asha@example.com/)).toBe(true)
  await tap('Done')
  expect(shown(/^The link is on its way/)).toBe(false)
  // The link was opened somewhere else. The app hears of it with the next news.
  me = { ...me, verified: true }
  await act(() => account.sync(true))
  expect(shown('Email, not confirmed yet')).toBe(false)
  expect(shown('Confirm your email')).toBe(false)
})

test('another code can be asked for after a minute, and there is a way back', async () => {
  await open('/')
  await type('Email', me.email)
  await tap('Forgot your password?')
  await tap('Send code')
  await pause(61_000)
  await tap('Send a new code')
  expect(sent.filter(({ path }) => path === '/auth/recovery')).toHaveLength(2)
  expect(shown(/^Send a new code in/)).toBe(true)
  await tap('Back to sign in')
  expect(shown('Welcome back')).toBe(true)
})

test('it says so when the server cannot send codes', async () => {
  refuse['/auth/recovery'] = { status: 503, code: 'CODES_OFF', message: 'Codes are not set up on this server yet.' }
  await open('/')
  await type('Email', me.email)
  await tap('Forgot your password?')
  await tap('Send code')
  expect(shown('Codes are not set up on this server yet.')).toBe(true)
})

test('with a password from an admin nothing opens until they chose their own', async () => {
  me = { ...me, role: 'Member', temporary: true }
  await open('/')
  await signIn()
  expect(shown('Choose your own password')).toBe(true)
  expect(account.get().db).toBeNull()
  await pause(31_000)
  expect(shown('Choose your own password')).toBe(true)
  await type('Password', 'only-mine-now')
  await tap('Save and open the app')
  expect(sent).toMatchObject([{ path: '/me/first-password', method: 'PUT', body: { password: 'only-mine-now' } }])
  expect(shown('Choose your own password')).toBe(false)
  expect(account.get().db).not.toBeNull()
})

test('the super admin creates an admin, and sees the password once', async () => {
  await openPeople()
  await tap('Create account')
  await type('Name', 'Test Person')
  await type('Email', 'ravi@example.com')
  await tap('Create account')
  expect(shown('Someone already uses that email.')).toBe(true)
  await type('Email', 'test@example.com')
  await type('Mobile number', '12345')
  await tap('Create account')
  expect(shown('Enter a mobile number with ten digits.')).toBe(true)
  await type('Mobile number', '+91 90000 00009')
  await tap('Admin')
  await tap('Create account')
  expect(sent).toMatchObject([{ path: '/admin/people', body: { email: 'test@example.com', role: 'Admin' } }])
  expect(sent[0].body.password).toBeUndefined()
  expect(shown('Test’s account is ready')).toBe(true)
  expect(shown('maple-river-4821')).toBe(true)
  await tap('Done')
  await pause(1000)
  expect(shown('maple-river-4821')).toBe(false)
  expect(shown('Has not signed in yet')).toBe(true)
})

test('the super admin changes a role, and signs someone out', async () => {
  await openPeople()
  await tap(/^Ravi Nair, /)
  await tap('Admin')
  expect(sent.at(-1)).toMatchObject({ path: '/admin/people/u3/role', method: 'PUT', body: { role: 'Admin' } })
  await tap('Sign out')
  expect(sent.at(-1)).toMatchObject({ path: '/admin/people/u3/sessions', method: 'DELETE' })
})

test('whoever has never signed in can be given another password', async () => {
  people = people.map((person) => (person.id === 'u3' ? { ...person, invited: true } : person))
  await openPeople()
  await tap(/^Ravi Nair, /)
  await tap(/^New password/)
  await tap('Type the password myself')
  await type('Password', 'short')
  await tap('Set this password')
  expect(shown('Use at least eight characters.')).toBe(true)
  await type('Password', 'from-the-boss')
  await tap('Set this password')
  expect(sent.at(-1)).toMatchObject({ path: '/admin/people/u3/password', body: { password: 'from-the-boss' } })
  expect(shown('Ravi has a new password')).toBe(true)
})

test('once somebody uses their account, only they can choose a password', async () => {
  await openPeople()
  await tap(/^Ravi Nair, /)
  expect(shown('New password')).toBe(false)
  await tap(/^Forgotten password/)
  expect(shown(/^Only Ravi can choose a new password\. .* sends a code to ravi@example\.com\.$/)).toBe(true)
  expect(shown(/enter another address under Details/)).toBe(true)
  expect(screen.queryAllByLabelText('Password')).toHaveLength(0)
  await tap('Done')
  await pause(1000)
  expect(sent).toEqual([])
})

test('codes may go to an unconfirmed address once its owner says yes, and that can be taken back', async () => {
  people = people.map((person) => (person.id === 'u3' ? { ...person, verified: false } : person))
  await openPeople()
  await tap(/^Ravi Nair, /)
  await tap(/^Forgotten password/)
  expect(shown(/Nobody has confirmed ravi@example\.com yet/)).toBe(true)
  await tap('Let codes go there')
  await pause(1000)
  expect(sent.at(-1)).toMatchObject({
    ...{ path: '/admin/people/u3/address', method: 'PUT' },
    body: { email: 'ravi@example.com' },
  })
  expect(shown('Codes shall go to this address')).toBe(true)
  expect(shown(/^Waits for a yes from Ravi\. .* it counts from Wednesday 30 December, 9:54 pm\.$/)).toBe(true)
  await tap('Take back')
  expect(sent.at(-1)).toMatchObject({ path: '/admin/people/u3/address', method: 'DELETE' })
  expect(shown('Codes shall go to this address')).toBe(false)
})

test('a new address in the details waits for its owner', async () => {
  await openPeople()
  await tap(/^Ravi Nair, /)
  await tap(/^Details/)
  expect(shown(/^Ravi has to say yes to a new address/)).toBe(true)
  await type('Email', 'ravi.new@example.com')
  await tap('Save')
  await pause(1000)
  expect(shown('ravi.new@example.com')).toBe(true)
  expect(shown('New address waits for a yes')).toBe(true)
  expect(account.get().people.find(({ id }) => id === 'u3')!.email).toBe('ravi@example.com')
})

describe('the owner of an account is asked about a new address', () => {
  const moving: Moving = { email: 'asha.new@example.com', from: '2026-12-30T21:54' }
  beforeEach(() => (me = { ...me, role: 'Member', moving }))

  test('a no on Home stops it', async () => {
    await open('/')
    await signIn()
    expect(shown('Is this your new email address?')).toBe(true)
    await tap('Answer')
    expect(shown(/no longer with asha@example\.com\. Whoever reads that inbox/)).toBe(true)
    await tap('No, stop it')
    await pause(1000)
    expect(sent).toMatchObject([
      { path: '/me/address', method: 'PUT', body: { email: 'asha.new@example.com', agree: false } },
    ])
    expect(shown('Stopped. Everything stays as it was.')).toBe(true)
    expect(shown('Is this your new email address?')).toBe(false)
    expect(account.get().me?.email).toBe('asha@example.com')
  })

  test('a yes in Profile counts at once, and nobody is signed out', async () => {
    await open('/')
    await signIn()
    await open('/profile')
    await tap(/^Is this your new email address/)
    await tap('Yes, it’s mine')
    await pause(1000)
    expect(sent.at(-1)!.body).toEqual({ email: 'asha.new@example.com', agree: true })
    expect(account.get().me).toMatchObject({ email: 'asha.new@example.com', verified: true })
    expect(shown('asha.new@example.com')).toBe(true)
  })

  test('it says so when the server refuses, and the question stays', async () => {
    refuse['/me/address'] = { status: 409, code: 'EMAIL_TAKEN', message: 'Another account already uses that email.' }
    await open('/')
    await signIn()
    await tap('Answer')
    await tap('Yes, it’s mine')
    expect(shown('Another account already uses that email.')).toBe(true)
    expect(account.get().me?.moving).toEqual(moving)
  })
})

test('everybody can look up what admins did with their account', async () => {
  me = { ...me, role: 'Member' }
  await open('/')
  await signIn()
  await open('/profile')
  await tap(/^Your privacy/)
  await tap(/^What was done with your account/)
  expect(shown('New email address entered')).toBe(true)
  // It does not say by whom.
  expect(shown('26 Dec, 9:30 am')).toBe(true)
})

test('a role that the server refuses goes back to what it was', async () => {
  refuse['/admin/people/u3/role'] = { status: 403, code: 'FORBIDDEN', message: 'Only the super admin can do that.' }
  await openPeople()
  await tap(/^Ravi Nair, /)
  await tap('Admin')
  expect(shown('Only the super admin can do that.')).toBe(true)
  expect(account.get().people.find(({ id }) => id === 'u3')!.role).toBe('Member')
})

test('deleting asks first, can be undone, and erasing is for good', async () => {
  await openPeople()
  const remove = async () => {
    await tap(/^Ravi Nair, /)
    await tap('Delete account')
    expect(shown(/You can restore the account for 30 days/)).toBe(true)
    await tap('Delete account')
    await pause(1000)
  }
  await remove()
  expect(sent.at(-1)).toMatchObject({ path: '/admin/people/u3', method: 'DELETE' })
  expect(shown('Deleted')).toBe(true)
  await tap('Undo')
  expect(sent.at(-1)!.path).toBe('/admin/people/u3/restore')
  expect(shown('Deleted')).toBe(false)
  await remove()
  await tap(/^Ravi Nair, Erased on 26 January/)
  await tap('Erase it now')
  expect(shown(/Nobody can bring it back/)).toBe(true)
  await tap('Erase for good')
  await pause(1000)
  expect(sent.at(-1)!.path).toBe('/admin/people/u3/erase')
  expect(shown('Ravi Nair')).toBe(false)
})

test('the changes say who did what', async () => {
  await openPeople()
  await tap('Changes')
  expect(shown('New password given')).toBe(true)
  expect(shown(/^Ravi Nair · by Bela Shah · 27 Dec/)).toBe(true)
})

test('an admin looks after members, without the powers of the super admin', async () => {
  me = { ...me, role: 'Admin' }
  people = people.filter(({ role }) => role === 'Member')
  await openPeople()
  expect(shown('Changes')).toBe(false)
  await tap(/^Ravi Nair, /)
  expect(shown('Forgotten password')).toBe(true)
  expect(shown('Sign out everywhere')).toBe(true)
  expect(shown('Delete account')).toBe(false)
  expect(screen.queryAllByLabelText('Role')).toHaveLength(0)
  await tap(/^Details/)
  expect(shown('Only the super admin can change it.')).toBe(true)
  await type('Name', 'Ravi Kumar')
  await tap('Save')
  expect(sent.at(-1)).toEqual({
    ...{ path: '/admin/people/u3', method: 'PATCH' },
    body: { name: 'Ravi Kumar', phone: '+91 98765 43210' },
  })
})

test('a member has no People page, not even by its address', async () => {
  me = { ...me, role: 'Member' }
  await openPeople()
  expect(screen).toHavePathname('/profile')
  expect(shown('Create account')).toBe(false)
  expect(account.get().people).toEqual([])
})
