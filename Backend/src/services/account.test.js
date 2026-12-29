// What both apps do with a ledger, against the real server: a clean start, saving at once and catching up later.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { startTest } = require('../db/testStore')
const { createAccount } = require('../../../Frontend/src/domain/account.js')
const { fresh } = require('../../../Frontend/src/domain/model.js')
const { migrateLedger } = require('../../../Frontend/src/domain/storage.js')
const { book } = require('../../../Frontend/tests/fixtures/ledger.js')
const today = '2026-12-27'

/** One phone. `wire` can be cut, before a request leaves or after it has arrived. */
function phone(config) {
  const wire = { cut: '' }
  const asked = []
  const lost = () => Object.assign(Error('No connection.'), { status: 0 })
  async function request(path, { method = 'GET', body, token, headers } = {}) {
    if (wire.cut === 'before') throw lost()
    asked.push(method + ' ' + path)
    const response = await fetch(config.origin + '/api/v1' + path, {
      method,
      headers: {
        'X-Client': 'native',
        'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
    })
    const answer = await response.json()
    if (wire.cut === 'after') throw lost()
    const { message, code } = answer.error ?? {}
    if (!response.ok) throw Object.assign(Error(message), { status: response.status, code })
    return answer
  }
  return { account: createAccount({ request }), wire, asked }
}
const expense = (id, amount) => ({
  id,
  type: 'expense',
  cat: 'food',
  level: 1,
  note: 'Snack',
  amount,
  date: today,
  time: '12:00',
})
function add(account, row) {
  const { db } = account.get()
  return account.save(['/entries', row], { ...db, rows: [...db.rows, row] }, 'Snack added.')
}

test('an account as both apps hold it', async (t) => {
  const { config, owner, store, close } = await startTest()
  t.after(close)
  const { email, password } = owner
  const one = phone(config),
    two = phone(config)
  const { account } = one
  const inDatabase = () => store.entries.countDocuments({})
  await account.signIn(email, password)
  await account.sync(true)

  await t.test('a new account has nothing at all, and starts with nothing made up', async () => {
    assert.equal(account.get().loaded, true)
    assert.equal(account.get().db, null)
    assert.equal(await store.ledgers.countDocuments({}), 0)
    account.save(['/ledger', {}], migrateLedger(fresh(today)))
    await account.sync()
    const { db, problem } = account.get()
    assert.equal(problem, '')
    const { opening, rows, bills, goals, plans, rates, reviewed } = db
    assert.deepEqual([opening, rows, bills, goals, plans, rates, reviewed], [0, [], [], [], [], [], {}])
    const names = ['entries', 'bills', 'goals', 'reviews']
    assert.deepEqual(await Promise.all(names.map((name) => store[name].countDocuments({}))), [0, 0, 0, 0])
  })

  await t.test(
    'a change shows before the server knows, and is stored once however often it was sent',
    async () => {
      one.wire.cut = 'before'
      add(account, expense('offline-1', 1000))
      assert.equal(account.get().db.rows.length, 1)
      await account.sync()
      assert.deepEqual(
        [account.get().offline, account.get().waiting.length, await inDatabase()],
        [true, 1, 0]
      )
      // The server stores it, but its answer never comes back.
      one.wire.cut = 'after'
      await account.sync()
      assert.deepEqual([account.get().waiting.length, await inDatabase()], [1, 1])
      one.wire.cut = ''
      await account.sync()
      assert.deepEqual(
        [account.get().offline, account.get().waiting.length, await inDatabase()],
        [false, 0, 1]
      )
      assert.deepEqual(
        account.get().db.rows.map(({ id }) => id),
        ['offline-1']
      )
    }
  )

  await t.test('two devices end up with the same figures', async () => {
    await two.account.signIn(email, password)
    await two.account.sync(true)
    add(account, expense('from-one', 2000))
    await account.sync()
    // The other one does not know about it yet. Its entry goes after it.
    add(two.account, expense('from-two', 3000))
    await two.account.sync()
    await account.sync(true)
    assert.deepEqual(account.get().db, two.account.get().db)
    assert.equal(account.get().db.rows.length, 3)
  })

  await t.test('looking for news brings only what is new', async () => {
    const before = account.get().db
    one.asked.length = 0
    await account.sync(true)
    assert.equal(account.get().db, before)
    assert.equal(one.asked.length, 1)
    assert.match(one.asked[0], /^GET \/bootstrap\?since=.+/)
  })

  await t.test('everything can be erased, and that can be undone', async () => {
    await account.restore(migrateLedger(book()))
    const full = account.get().db
    assert.equal(full.rows.length, book().rows.length)
    const key = await account.restore(migrateLedger(fresh(today)))
    const { opening, rows, bills, goals } = account.get().db
    assert.deepEqual([opening, rows, bills, goals], [0, [], [], []])
    account.undo(key)
    await account.sync(true)
    assert.equal(account.get().problem, '')
    assert.equal(account.get().db.rows.length, full.rows.length)
    assert.deepEqual(account.get().db.bills, full.bills)
  })
})

test('a browser that only looks for news does not keep someone signed in', async (t) => {
  const { config, owner, store, close } = await startTest()
  t.after(close)
  const { email, password } = owner
  const api = config.origin + '/api/v1'
  let cookie = ''
  async function browser(path, body, headers = {}) {
    const response = await fetch(api + path, {
      method: body ? 'POST' : 'GET',
      headers: { Origin: config.origin, 'Content-Type': 'application/json', Cookie: cookie, ...headers },
      body: body && JSON.stringify(body),
    })
    const added = response.headers.getSetCookie().map((text) => text.split(';')[0])
    if (added.length) cookie = [cookie, ...added].filter(Boolean).join('; ')
    assert.ok(response.ok, path + ' ' + response.status)
    return (await response.json()).data
  }
  const { csrf } = await browser('/auth/csrf')
  const guard = { 'X-CSRF-Token': csrf }
  await browser('/auth/sessions', { email, password }, guard)
  await browser('/ledger', {}, { ...guard, 'If-Match': '"0"', 'Idempotency-Key': randomUUID() })
  const soon = new Date(Date.now() + 60000)
  const left = async (path) => {
    await store.sessions.updateMany({}, { $set: { expires: soon } })
    await browser(path)
    return (await store.sessions.findOne({}).lean()).expires.getTime() - Date.now()
  }
  assert.ok((await left('/bootstrap?since=x')) <= 60000)
  assert.ok((await left('/ledger/changes?since=x')) <= 60000)
  assert.ok((await left('/bootstrap')) > 60000, 'opening the app counts as using it')
})
