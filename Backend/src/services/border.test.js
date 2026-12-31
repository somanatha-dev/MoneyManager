// The border between the account that runs MoneyManager and everybody's money. Every request of the API is tried from both
// sides. The list comes from the contract, so a request that is added later is tried too, and has to be on one of them.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { startTest, createClient } = require('../db/testStore')
const { makeSuperAdmin } = require('./identity')
const { requests } = require('../routes/contract')
const { lists } = require('../db/shape')
const { sample } = require('../../../Frontend/tests/fixtures/ledger.js')

const nobodysId = 'a'.repeat(24)
const today = '2026-12-27'
/** What everybody has: signing in, their own details, and sending a report. `/bootstrap` says who is there. */
const isOwn = ({ path }) => /^\/(auth|me|reports|bootstrap)\b/.test(path)
const isControl = ({ path }) => path.startsWith('/admin/')
const mine = requests.filter(({ free }) => !free)
const forMoney = mine.filter((request) => !isOwn(request) && !isControl(request))
const forControl = mine.filter(isControl)

/** Everything that belongs to a ledger, and the ledgers themselves. */
const kept = [
  'ledgers',
  'operations',
  'exports',
  'reviews',
  'removals',
  'conversations',
  'turns',
  'proposals',
]
const places = [...new Set([...kept, 'dismissals', ...Object.values(lists).map(({ name }) => name)])]
const countAll = async (store) =>
  Object.fromEntries(
    await Promise.all(places.map(async (name) => [name, await store[name].countDocuments()]))
  )

/** Asks everything in the list, with details that would be right for some of them. */
async function tryAll(client, list, code) {
  const spend = { type: 'expense', amount: 100, cat: 'food', date: today, time: '10:00' }
  const bodies = {
    'post /ledger': { opening: { start: '2026-11-01', opening: 0 } },
    'post /entries': spend,
    'post /imports/validate': { ledger: sample() },
    'post /imports/:importId/commit': { confirmed: true },
    'post /exports': { from: '2026-12-01', to: today, format: 'pdf' },
    'post /assistant/turns': { key: randomUUID(), question: 'Lunch 120 today' },
    'patch /assistant/settings': { cloud: true },
    'post /admin/people': { name: 'X', email: 'x@example.test' },
  }
  for (const { method, path, name } of list) {
    const address = path.slice(1).replace(/:\w+/g, nobodysId)
    const body = method === 'get' ? undefined : (bodies[name] ?? {})
    const { error } = await client(address, body, { method: method.toUpperCase(), status: 403, version: 0 })
    assert.deepEqual([name, error.code], [name, code])
  }
}

test('the border between control and money', async (t) => {
  const { config, owner, boss, store, close } = await startTest({ questionsPerMinute: 1000 })
  t.after(close)
  const signIn = async ({ email, password }) => {
    const client = createClient(config)
    await client('auth/sessions', { email, password }, { status: 201 })
    return client
  }
  const control = await signIn(boss)
  const person = await signIn(owner)
  await person('ledger', { opening: { start: '2026-11-01', opening: 0 } }, { status: 201 })

  await t.test('every request is on one side, or for everybody', () => {
    assert.ok(forMoney.length >= 45, String(forMoney.length))
    assert.ok(forControl.length >= 18, String(forControl.length))
  })

  await t.test(
    'the account that runs MoneyManager gets nothing about money, and leaves nothing',
    async () => {
      const before = await countAll(store)
      await tryAll(control, forMoney, 'CONTROL')
      assert.deepEqual(await countAll(store), before)
      const { data } = await control('bootstrap')
      assert.deepEqual([data.me.role, data.ledger], ['Super admin', null])
    }
  )

  await t.test('no other way of writing an address leads around it', async () => {
    for (const path of [
      'Ledger/changes',
      'ledger/changes/',
      'backups/export/',
      '//ledger/changes',
      'entries',
    ])
      for (const method of ['GET', 'POST', 'PUT', 'DELETE'])
        await control(path, method === 'GET' ? null : {}, { method, status: [403, 404] })
  })

  await t.test('and nobody with money gets anything about the others', async () => {
    await tryAll(person, forControl, 'ADMIN_ONLY')
  })

  await t.test('what everybody has works on both sides', async () => {
    for (const client of [control, person])
      for (const path of ['me', 'auth/session', 'auth/devices', 'me/preferences', 'me/history', 'bootstrap'])
        await client(path)
    await control('admin/people')
    await control('admin/history')
    await control('admin/reports')
  })

  await t.test('the control centre hears what the server can do, and nothing about anybody', async () => {
    const { data } = await control('admin/server')
    assert.deepEqual(
      [data.version, data.email, data.codes, data.codesFor, data.app],
      ['local', 'off', 'mobile', 'off', '']
    )
    assert.deepEqual([data.ai.ready, data.ai.reason], [false, 'off'])
    assert.match(data.ai.hint, /AI_ENABLED/)
    config.release = { latest: { version: '3.0.0', build: 20 }, minimum: { build: 0 }, url: '', notes: '' }
    assert.equal((await control('admin/server')).data.app, '3.0.0 (20)')
  })

  await t.test('an account with money never becomes the super admin', async () => {
    await assert.rejects(makeSuperAdmin(store, { ...details(owner), password: 'Test-password-1' }), {
      code: 'HAS_MONEY',
    })
    await person('bootstrap')
    assert.equal((await control('me')).data.role, 'Super admin')
  })
})

const details = ({ email, name, phone }) => ({ email, name, phone })

test('a super admin from before version 3, who has money in the same account', async (t) => {
  const { config, owner, boss, store, close } = await startTest()
  t.after(close)
  // As version 2 left it: one account for both.
  await store.users.deleteOne({ email: boss.email })
  await store.users.updateOne({ email: owner.email }, { $set: { role: 'Super admin' } })
  const old = createClient(config)
  await old('auth/sessions', { email: owner.email, password: owner.password }, { status: 201 })
  // Without a ledger it is a control account already.
  await old('ledger', {}, { status: 403 })
  await store.users.updateOne({ email: owner.email }, { $set: { role: 'Member' } })
  await old('ledger', { opening: { start: '2026-11-01', opening: 0 } }, { status: 201 })
  await store.users.updateOne({ email: owner.email }, { $set: { role: 'Super admin' } })
  const spend = { type: 'expense', amount: 4200, cat: 'food', date: today, time: '10:00' }

  await t.test('everything goes on as before', async () => {
    await old('entries', spend)
    await old('assistant')
    await old('admin/people')
    await old('admin/reports')
    assert.equal((await old('bootstrap?since=')).data.ledger.rows.length, 1)
  })

  await t.test('locked out, the command gives a new password and touches nothing else', async () => {
    const next = 'Test-' + randomUUID()
    assert.deepEqual(await makeSuperAdmin(store, { ...details(owner), password: next }), {
      id: owner.id,
      isNew: false,
    })
    await old('me', null, { status: 401 })
    await old('auth/sessions', { email: owner.email, password: next }, { status: 201 })
    assert.equal((await old('bootstrap?since=')).data.ledger.rows.length, 1)
  })

  await t.test('with another address the two are apart, and nothing is lost', async () => {
    const { isNew } = await makeSuperAdmin(store, { ...details(boss), password: boss.password })
    assert.equal(isNew, true)
    // The same phone goes on, without signing in again.
    const { me, ledger } = (await old('bootstrap?since=')).data
    assert.deepEqual([me.role, ledger.rows.length], ['Member', 1])
    await old('entries', { ...spend, amount: 5100, time: '11:00' })
    await tryAll(old, forControl, 'ADMIN_ONLY')
    const control = createClient(config)
    await control('auth/sessions', { email: boss.email, password: boss.password }, { status: 201 })
    assert.ok((await control('admin/people')).data.people.some(({ name }) => name === owner.name))
    await tryAll(control, forMoney, 'CONTROL')
    assert.equal(await store.entries.countDocuments(), 2)
  })
})
