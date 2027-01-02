import './setup'
import { createAccount } from '@/domain/account.js'
import { changesBetween } from '@/domain/changes.js'
import { deleteEntryCommand, entryCommand, reviewCommand, startCommand, type Command } from '@/domain/commands.js'
import { changeEntry, fresh } from '@/domain/model.js'
import { migrateLedger } from '@/domain/storage.js'
import { ApiError, type Options } from '@/lib/api'
import { disk } from '@/state/store'
import type { LedgerData, Row } from '@/types'

const owner = { id: 'u1', name: 'Asha', email: 'asha@example.com', phone: '', role: 'Member' as const }
const blank = () => migrateLedger(fresh('2026-12-01'))
const entry = (id: string, amount = 100, props: Partial<Row> = {}): Row => ({
  ...{ id, amount, type: 'expense', date: '2026-12-20', time: '10:00', note: '', cat: 'food', level: 1, fixed: false },
  ...props,
})

/** Behaves like the backend towards one person: revisions, keys that count once, and only sending what changed. */
function createServer(db: LedgerData | null = blank()) {
  const server = {
    db,
    revision: db ? 1 : 0,
    online: true,
    /** Saves the next change, but the connection is gone before its answer arrives. */
    swallow: false,
    asked: [] as string[],
    person: owner,
    /** Holds back the answers to changes. */
    slowly: Promise.resolve() as Promise<void>,
    tokens: new Set<string>(),
    /** Deleting the account also takes a code. */
    needsCode: false,
    write: (next: LedgerData) => record(next),
    request,
  }
  const history = new Map<number, LedgerData | null>([[server.revision, db]])
  const answers = new Map<string, { revision: number; answer: any }>()
  const meta = () => ({ asOf: new Date().toISOString(), revision: server.revision, mark: 'l.' + server.revision })
  function record(next: LedgerData) {
    server.db = next
    history.set(++server.revision, next)
  }
  function run(path: string, method: string, body: any): LedgerData {
    const [, kind, id, action] = path.split('/')
    if (kind === 'ledger') return { ...blank(), ...body.opening }
    const db = server.db!
    if (kind === 'reviews') return { ...db, reviewed: { ...db.reviewed, [id]: true } }
    if (action === 'undo') {
      const done = answers.get(id)
      if (done?.revision !== server.revision) throw new ApiError('Only the last change can be undone.', 409)
      return history.get(server.revision - 1)!
    }
    const { allowDuplicate, ...fields } = body ?? {}
    if (method === 'POST') {
      if (fields.amount === 13) throw new ApiError('Not that amount.', 409, 'LEDGER_CONFLICT')
      return changeEntry(db, fields)
    }
    const old = db.rows.find((row) => row.id === id)
    if (!old) throw new ApiError('Record unavailable.', 404)
    return changeEntry(db, { ...old, ...fields }, method === 'DELETE')
  }
  async function request(path: string, { method = 'GET', body, headers = {}, token }: Options = {}): Promise<any> {
    server.asked.push(method + ' ' + path)
    await null
    if (!server.online) throw new ApiError('No connection.')
    if (path === '/auth/sessions') {
      if ((body as any).password !== 'right') throw new ApiError('Email or password is incorrect.', 401)
      const made = 't' + (server.tokens.size + 1)
      server.tokens.add(made)
      return { data: { me: server.person, token: made }, meta: meta() }
    }
    if (!server.tokens.has(token!)) throw new ApiError('Sign in again.', 401)
    if (path === '/me' && method === 'DELETE') {
      const { password, code } = body as any
      if (password !== 'right') throw new ApiError('Check your current password.', 403, 'REAUTH')
      if (server.needsCode && !code) return { data: { step: 'code', to: 'a•••@example.com', wait: 60 }, meta: meta() }
      server.tokens.clear()
      return { data: { erasedOn: '2027-01-30' }, meta: meta() }
    }
    if (path.startsWith('/ledger/changes')) return { data: {}, meta: meta() }
    if (path === '/auth/session') return { data: { me: server.person }, meta: meta() }
    if (path.startsWith('/bootstrap')) {
      const since = Number(path.split('.')[1] ?? -1)
      const before = history.get(since)
      const news =
        since === server.revision
          ? {}
          : before
            ? { changes: changesBetween(before, server.db!) }
            : { ledger: server.db }
      return structuredClone({ data: { me: server.person, preferences: {}, ...news }, meta: meta() })
    }
    if (path === '/me/preferences') return { data: body, meta: meta() }
    await server.slowly
    const key = headers['Idempotency-Key']
    const revision = Number(JSON.parse(headers['If-Match']))
    const known = answers.get(key)
    if (known) return known.answer
    if (revision !== server.revision) throw new ApiError('It changed.', 412, 'STALE')
    const before = server.db
    record(run(path, method, body))
    const news = before ? { changes: changesBetween(before, server.db!) } : { ledger: server.db }
    const answer = structuredClone({ data: news, meta: { ...meta(), operation: key } })
    answers.set(key, { revision: server.revision, answer })
    if (server.swallow) {
      server.swallow = server.online = false
      throw new ApiError('No connection.')
    }
    return answer
  }
  return server
}
type Server = ReturnType<typeof createServer>

/** One phone. Its storage outlives the app, so `phone(server, vault)` opens the app again. */
const vaultOf = () => {
  let value: string | null = null
  return { read: () => value, write: (next: string) => void (value = next), remove: () => void (value = null) }
}
const phone = (server: Server, secret = vaultOf()) => createAccount({ request: server.request as any, secret, disk })
async function signedIn(server: Server, vault = vaultOf()) {
  const account = phone(server, vault)
  await account.signIn(owner.email, 'right')
  await account.sync(true)
  return account
}
type Account = ReturnType<typeof phone>
const add = (account: Account, row: Row) =>
  account.save(entryCommand(row, { allowDuplicate: true }), changeEntry(account.get().db!, row), 'Dining, ₹1.')
const change = (account: Account, row: Row) =>
  account.save(entryCommand(row, { edit: true }), changeEntry(account.get().db!, row), 'Updated. Dining, ₹2.')
const amounts = (db: LedgerData | null) => db?.rows.map((row) => row.amount)

beforeEach(() => {
  jest.useFakeTimers()
  localStorage.clear()
})
afterEach(() => jest.useRealTimers())

test('signs in, brings the ledger, and says why when it cannot', async () => {
  const account = phone(createServer())
  await expect(account.signIn(owner.email, 'wrong')).rejects.toThrow('Email or password is incorrect.')
  expect(account.get().me).toBeNull()
  await account.signIn(owner.email, 'right')
  expect(account.get()).toMatchObject({ me: owner, loaded: false, db: null })
  await account.sync(true)
  expect(account.get()).toMatchObject({ loaded: true, offline: false })
  expect(account.get().db!.cats.length).toBeGreaterThan(4)
})

test('a change shows at once, and the answer does not draw it again', async () => {
  const server = createServer()
  const account = await signedIn(server)
  add(account, entry('a'))
  const shown = account.get().db
  expect(amounts(shown)).toEqual([100])
  expect(server.db!.rows).toEqual([])
  await account.sync()
  expect(account.get().waiting).toEqual([])
  expect(account.get().db).toBe(shown)
  expect(server.db).toEqual(shown)
})

test('asking again while nothing is new writes nothing and draws nothing', async () => {
  const server = createServer()
  const account = await signedIn(server)
  add(account, entry('a'))
  await account.sync()
  account.flush()
  const writes = jest.spyOn(disk, 'write')
  const draws = jest.fn()
  account.subscribe(draws)
  await account.sync(true)
  jest.advanceTimersByTime(5000)
  expect(server.asked.at(-1)).toMatch('/bootstrap')
  expect([writes.mock.calls.length, draws.mock.calls.length]).toEqual([0, 0])
  server.write(changeEntry(server.db!, entry('b', 40)))
  await account.sync(true)
  jest.advanceTimersByTime(5000)
  expect(writes).toHaveBeenCalledTimes(1)
  expect(amounts(disk.read('account:u1').db)).toEqual([100, 40])
  writes.mockRestore()
})

test('changes made without a connection wait, survive a restart, and arrive in order', async () => {
  const server = createServer()
  const vault = vaultOf()
  const account = await signedIn(server, vault)
  account.flush()
  server.online = false
  add(account, entry('a'))
  change(account, entry('a', 250))
  add(account, entry('b', 40))
  await account.sync()
  expect(account.get().offline).toBe(true)

  const again = phone(server, vault)
  expect(amounts(again.get().db)).toEqual([250, 40])
  expect(again.get().waiting).toHaveLength(3)
  server.online = true
  await again.sync()
  expect(again.get()).toMatchObject({ waiting: [], offline: false })
  expect(amounts(server.db)).toEqual([250, 40])
})

test('tries again by itself, waiting longer each time', async () => {
  const server = createServer()
  const account = await signedIn(server)
  server.online = false
  add(account, entry('a'))
  await account.sync()
  const before = server.asked.length
  await jest.advanceTimersByTimeAsync(60_000)
  expect(server.asked.length - before).toBeLessThan(6)
  server.online = true
  await jest.advanceTimersByTimeAsync(31_000)
  expect(amounts(server.db)).toEqual([100])
  expect(account.get().offline).toBe(false)
})

test('a change whose answer got lost is saved once', async () => {
  const server = createServer()
  const vault = vaultOf()
  const account = await signedIn(server, vault)
  server.swallow = true
  add(account, entry('a'))
  await account.sync()
  expect(account.get().waiting).toHaveLength(1)
  server.online = true
  // The app was closed before the ledger itself was written, so it only has the list of changes.
  const again = phone(server, vault)
  expect(again.get()).toMatchObject({ db: null, loaded: false })
  await again.sync(true)
  expect(amounts(again.get().db)).toEqual([100])
  expect(again.get().waiting).toEqual([])
  expect(server.revision).toBe(2)
})

test('follows what another device did, and goes after it', async () => {
  const server = createServer()
  const [one, two] = [await signedIn(server), await signedIn(server)]
  add(one, entry('a'))
  await one.sync()
  add(two, entry('b', 40))
  await two.sync()
  expect(two.get().waiting).toEqual([])
  expect(amounts(server.db)).toEqual([100, 40])
  expect(two.get().db).toEqual(server.db)
  await one.sync(true)
  expect(one.get().db).toEqual(server.db)
})

test('does not overwrite a record that another device changed first', async () => {
  const server = createServer()
  const one = await signedIn(server)
  add(one, entry('a'))
  add(one, entry('b'))
  await one.sync()
  const two = await signedIn(server)
  change(one, entry('a', 500))
  await one.sync()
  add(two, entry('c', 60))
  change(two, entry('b', 800))
  change(two, entry('a', 700))
  await two.sync()
  expect(two.get().problem).toBe('Not saved: Dining, ₹2. It was changed on another device first.')
  expect(server.db!.rows.map((row) => [row.id, row.amount])).toEqual([
    ['a', 500],
    ['c', 60],
    ['b', 800],
  ])
  expect(two.get().db).toEqual(server.db)
})

test('takes back only the change the server refuses', async () => {
  const server = createServer()
  const account = await signedIn(server)
  add(account, entry('a', 13))
  add(account, entry('b', 40))
  await account.sync()
  expect(account.get().problem).toBe('Not saved: Dining, ₹1. Not that amount.')
  expect(amounts(account.get().db)).toEqual([40])
  expect(account.get().waiting).toEqual([])
  add(account, entry('c', 50))
  expect(account.get().problem).toBe('')
})

test('tells whoever made a change when it is refused or undone, and once', async () => {
  const server = createServer()
  const account = await signedIn(server)
  const told = jest.fn()
  const save = (row: Row) =>
    account.save(entryCommand(row, { allowDuplicate: true }), changeEntry(account.get().db!, row), 'Dining, ₹1.', () =>
      told(row.id)
    )
  save(entry('a', 13))
  save(entry('b', 40))
  await account.sync()
  expect(told.mock.calls).toEqual([['a']])
  const before = account.get().db!
  const key = save(entry('c', 50))
  account.undo(key, account.get().db!, before)
  account.undo(key, account.get().db!, before)
  expect(told.mock.calls).toEqual([['a'], ['c']])
})

test('undo works before and after a change was sent', async () => {
  const server = createServer()
  const account = await signedIn(server)
  const before = account.get().db!
  server.online = false
  await account.sync(true)
  const first = add(account, entry('a'))
  const second = add(account, entry('b'))
  account.undo(second, account.get().db!, changeEntry(before, entry('a')))
  expect(amounts(account.get().db)).toEqual([100])
  server.online = true
  await account.sync()
  expect(server.revision).toBe(2)
  account.undo(first, account.get().db!, before)
  expect(amounts(account.get().db)).toEqual([])
  await account.sync()
  expect(server.db!.rows).toEqual([])
  expect(account.get().waiting).toEqual([])
})

test('a new account sends its first ledger, and other changes after it', async () => {
  const server = createServer(null)
  const account = await signedIn(server)
  expect(account.get()).toMatchObject({ db: null, loaded: true })
  const first = { ...blank(), opening: 5000 }
  account.save(startCommand(first), first)
  account.save(reviewCommand('2026-12-02'), { ...first, reviewed: { '2026-12-02': true } })
  expect(account.get().db!.opening).toBe(5000)
  await account.sync()
  expect(server.db).toMatchObject({ opening: 5000, reviewed: { '2026-12-02': true } })
  expect(account.get().db).toEqual(server.db)
})

test('when access ends, unsent changes wait for the same person', async () => {
  const server = createServer()
  const vault = vaultOf()
  const account = await signedIn(server, vault)
  server.tokens.clear()
  account.flush()
  expect(localStorage.getItem('moneymanager:salary:1:account:u1')).not.toBeNull()
  add(account, entry('a'))
  await account.sync()
  expect(account.get().me).toBeNull()
  expect(vault.read()).toBeNull()
  // The phone may be in other hands now. Only what the server does not have is still here.
  await jest.advanceTimersByTimeAsync(5000)
  expect(localStorage.getItem('moneymanager:salary:1:account:u1')).toBeNull()
  await account.signIn(owner.email, 'right')
  await account.sync(true)
  expect(amounts(server.db)).toEqual([100])
})

test('can start again with a new copy, and keeps what was not sent', async () => {
  const server = createServer()
  const account = await signedIn(server)
  server.write(changeEntry(server.db!, entry('old', 300)))
  await account.sync(true)
  server.online = false
  add(account, entry('a'))
  account.startAgain()
  expect(account.get()).toMatchObject({ loaded: false, db: null })
  expect(account.get().waiting).toHaveLength(1)
  server.online = true
  await account.sync(true)
  expect(amounts(server.db)).toEqual([300, 100])
  expect(account.get().db).toEqual(server.db)
})

test('signing out leaves nothing of theirs on the phone', async () => {
  const server = createServer()
  const vault = vaultOf()
  const account = await signedIn(server, vault)
  add(account, entry('a'))
  await account.sync()
  account.flush()
  expect(localStorage.getItem('moneymanager:salary:1:account:u1')).toContain('"a"')
  account.signOut()
  expect(localStorage.getItem('moneymanager:salary:1:account:u1')).toBeNull()
  expect(localStorage.getItem('moneymanager:salary:1:waiting:u1')).toBeNull()
  expect(vault.read()).toBeNull()
  await jest.advanceTimersByTimeAsync(5000)
  expect(localStorage.getItem('moneymanager:salary:1:account:u1')).toBeNull()
  expect(phone(server, vault).get().me).toBeNull()
  expect(account.lastEmail()).toBe(owner.email)
})

test('deleting the account sends what waits first, and leaves nothing on the phone', async () => {
  const server = createServer()
  const vault = vaultOf()
  const account = await signedIn(server, vault)
  // Without a connection nothing happens, because what waits would be lost.
  server.online = false
  add(account, entry('a'))
  await expect(account.closeAccount('right')).rejects.toThrow('No connection.')
  expect(account.get().me?.id).toBe('u1')
  server.online = true
  await expect(account.closeAccount('wrong')).rejects.toThrow('Check your current password.')
  expect(account.get().me?.id).toBe('u1')
  expect(amounts(server.db)).toEqual([100])
  server.needsCode = true
  expect(await account.closeAccount('right')).toEqual({ step: 'code', to: 'a•••@example.com', wait: 60 })
  expect(account.get().me?.id).toBe('u1')

  account.flush()
  expect(await account.closeAccount('right', '123456')).toBeUndefined()
  expect([account.get().me, account.get().db, account.get().closed]).toEqual([null, null, '2027-01-30'])
  await jest.advanceTimersByTimeAsync(5000)
  const left = Object.keys(localStorage).filter((name) => /account|waiting|owner/.test(name))
  expect(left).toEqual([])
  expect(vault.read()).toBeNull()
  expect(account.lastEmail()).toBe('')
  expect(phone(server, vault).get().me).toBeNull()
  // Whoever signs in next hears nothing about it.
  await account.signIn(owner.email, 'right')
  expect(account.get().closed).toBe('')
})

test('an answer that comes after signing out never reaches the next person', async () => {
  const server = createServer()
  const account = await signedIn(server)
  let release = () => {}
  server.slowly = new Promise((resolve) => (release = resolve))
  add(account, entry('a'))
  while (!server.asked.includes('POST /entries')) await Promise.resolve()
  account.signOut()
  // The next person has used this phone before, so their ledger is here already.
  const me = { ...owner, id: 'u2' }
  const theirs = { db: blank(), revision: 9, mark: 'l.9', me, people: [], prefs: {}, prefsToSend: {} }
  localStorage.setItem('moneymanager:salary:1:account:u2', JSON.stringify(theirs))
  server.person = me
  await account.signIn('other@example.com', 'right')
  release()
  await jest.advanceTimersByTimeAsync(0)
  expect(account.get()).toMatchObject({ me: { id: 'u2' }, waiting: [], offline: false })
  expect(account.get().db).toEqual(blank())
  account.flush()
  await jest.advanceTimersByTimeAsync(2000)
  expect(localStorage.getItem('moneymanager:salary:1:account:u2')).not.toContain('"a"')
})

test('many changes at once are sent by one worker', async () => {
  const server = createServer()
  const account = await signedIn(server)
  server.asked.length = 0
  for (let i = 0; i < 12; i++) add(account, entry('e' + i, 100 + i))
  await account.sync()
  expect(server.asked).toEqual(Array(12).fill('POST /entries'))
  expect(amounts(server.db)).toEqual(amounts(account.get().db))
})

test('under an open sheet it only notices that access has ended, and changes nothing on screen', async () => {
  const server = createServer()
  const account = await signedIn(server)
  server.write(changeEntry(server.db!, entry('elsewhere')))
  const shown = account.get()
  await account.look(true)
  expect(account.get()).toBe(shown)
  await account.look()
  expect(amounts(account.get().db)).toEqual([100])
  server.tokens.clear()
  await account.look(true)
  expect(account.get().me).toBeNull()
})

test('without a ledger it notices that just as well, and asks nothing about money', async () => {
  const server = createServer(null)
  const account = await signedIn(server)
  server.asked.length = 0
  await account.look(true)
  expect(server.asked).toEqual(['GET /auth/session'])
  server.tokens.clear()
  await account.look(true)
  expect(account.get().me).toBeNull()
})

test('can begin with an answer that is already there, without asking again', async () => {
  const server = createServer()
  server.tokens.add('t1')
  const answer = await server.request('/bootstrap', { token: 't1' })
  server.asked.length = 0
  const account = phone(server)
  await account.begin(answer)
  expect(account.get()).toMatchObject({ me: owner, loaded: true, revision: 1 })
  expect(account.get().db).toEqual(server.db)
  expect(server.asked).toEqual([])
})

test('settings of the Home page follow the account', async () => {
  const server = createServer()
  const account = await signedIn(server)
  account.changePrefs({ showDay: false })
  expect(account.get().prefs).toEqual({ showDay: false })
  await account.sync()
  expect(server.asked).toContain('PATCH /me/preferences')
})

test('says exactly what a change did', () => {
  const db = { ...blank(), reviewed: { '2026-11-30': true, '2026-12-02': true } }
  const withRow = changeEntry(db, entry('a'))
  const nothing = { rows: [], cats: [], bills: [], goals: [], hints: [], removed: {}, reviewed: {} }
  expect(changesBetween(db, db)).toEqual(nothing)
  // A phone that was not opened since goals were added has no list of them yet.
  expect(changesBetween({ ...db, goals: undefined, hints: undefined }, db)).toEqual(nothing)
  // An entry on a day that was already checked opens that day again.
  const opened = changeEntry(db, entry('b', 5, { date: '2026-12-02' }))
  expect(changesBetween(db, opened)).toMatchObject({ rows: [{ id: 'b' }], reviewed: { '2026-12': [] } })
  expect(changesBetween(withRow, db).removed).toEqual({ rows: ['a'] })
  const later = { ...db, reminder: '21:00' }
  expect(changesBetween(db, later).settings).toMatchObject({ reminder: '21:00', start: '2026-12-01' })
  const command: Command = deleteEntryCommand('a')
  expect(command).toEqual(['/entries/a', null, 'delete'])
})
