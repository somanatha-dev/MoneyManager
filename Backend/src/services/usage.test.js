// Long, mixed use by two devices of one person, and several things at the same moment. `SEED` repeats a run.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { clean } = require('../db/cleaner')
const { startTest, createClient } = require('../db/testStore')
const { unpaid } = require('../../../Frontend/src/domain/bills.js')
const { outstanding, shift, summary } = require('../../../Frontend/src/domain/model.js')

const today = '2026-12-27'
const seed = Number(process.env.SEED) || 20261227
const steps = Number(process.env.STEPS) || 150

/** The same "random" numbers for the same seed. */
function randomFrom(state) {
  const next = () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const upTo = (n) => Math.floor(next() * n)
  return { upTo, chance: (share) => next() < share, one: (list) => list[upTo(list.length)] }
}
/** By id, because taking something back may change the order of entries. */
const sorted = (db) => ({
  ...db,
  ...Object.fromEntries(
    ['rows', 'cats', 'bills', 'goals', 'hints'].map((kind) => [
      kind,
      [...db[kind]].sort((a, b) => (a.id < b.id ? -1 : 1)),
    ])
  ),
})
const signedIn = async (config, { email, password }) => {
  const client = createClient(config)
  await client('auth/sessions', { email, password }, { status: 201 })
  return client
}

test('months of use in any order stay correct on every device', async (t) => {
  t.diagnostic('seed ' + seed)
  const { config, owner, store, close } = await startTest({ requestsPerMinute: 1e6 })
  t.after(close)
  const devices = [await signedIn(config, owner), await signedIn(config, owner)]
  await devices[0]('ledger', { opening: { start: '2026-09-01', opening: 5000000 } }, { status: 201 })
  const { upTo, chance, one } = randomFrom(seed)
  const date = () => shift(today, -upTo(100))
  const time = () => String(upTo(21)).padStart(2, '0') + ':' + String(upTo(60)).padStart(2, '0')
  const amount = () => 1 + upTo(500000)
  const idOf = (list) => one(list)?.id ?? 'none'
  const expense = (db) => ({
    ...{ type: 'expense', amount: amount(), date: date(), time: time() },
    ...{ cat: idOf(db.cats), note: 'n' + upTo(40), allowDuplicate: chance(0.8) },
  })
  const schedule = () => ({
    ...{ name: 'Bill ' + upTo(50), template: upTo(8), start: shift(today, upTo(80) - 60) },
    ...{
      interval: one([0, 1, 1, 2, 3, 12]),
      variable: chance(0.3),
      amount: amount(),
      level: upTo(3),
      lead: upTo(9),
    },
  })
  const does = {
    spend: (db) => ['post', 'entries', expense(db)],
    earn: () => ['post', 'entries', { type: 'income', amount: amount(), date: date(), time: time() }],
    borrow: () => [
      'post',
      'entries',
      { type: 'borrow', amount: amount(), date: date(), time: time(), note: 'Lender ' + upTo(4) },
    ],
    repay: (db) => [
      'post',
      'entries',
      {
        type: 'repay',
        amount: 1 + upTo(90000),
        date: today,
        time: time(),
        loan: idOf(db.rows.filter((x) => x.type === 'borrow')),
      },
    ],
    salary: () => ['post', 'entries', { type: 'salary', amount: 5000000, date: date(), time: time() }],
    edit: (db) => [
      'patch',
      'entries/' + idOf(db.rows),
      one([{ amount: amount() }, { date: date() }, { note: 'new' }]),
    ],
    delete: (db) => ['delete', 'entries/' + idOf(db.rows)],
    several: (db) => [
      'post',
      'entries/batch',
      {
        entries: Array.from({ length: 1 + upTo(4) }, () => {
          const { allowDuplicate, ...row } = expense(db)
          return { ...row, separate: allowDuplicate }
        }),
      },
    ],
    category: () => ['post', 'categories', { name: 'Category ' + upTo(60), level: upTo(3) }],
    archive: (db) => [
      'patch',
      'categories/' + idOf(db.cats),
      { archived: chance(0.3), name: 'Name ' + upTo(90) },
    ],
    bill: () => ['post', 'bills', schedule()],
    pay: (db) => {
      const item = one(unpaid(db, today).filter((x) => x.due <= shift(today, 40)))
      const paid = { original: item?.original, amount: amount(), date: today, time: time() }
      return [
        'post',
        `bills/${item?.b.id ?? 'none'}/payments`,
        { ...paid, cat: idOf(db.cats), separate: chance(0.7) },
      ]
    },
    move: (db) => {
      const item = one(unpaid(db, today))
      const patch = one([{ due: shift(today, upTo(20)) }, { amount: amount() }, { skip: true }])
      return ['patch', `bills/${item?.b.id ?? 'none'}/occurrences/${item?.original ?? today}`, patch]
    },
    revise: (db) => ['post', `bills/${idOf(db.bills)}/revisions`, { details: schedule() }],
    pause: (db) => ['post', `bills/${idOf(db.bills)}/pause`, {}],
    resume: (db) => ['post', `bills/${idOf(db.bills)}/resume`, { start: shift(today, upTo(30)) }],
    end: (db) => ['post', `bills/${idOf(db.bills)}/end`, {}],
    plan: () => [
      'patch',
      'plan',
      { plan: { since: one(['2026-10', '2026-11', '2026-12']), budget: amount() * 10 } },
    ],
    check: () => ['put', 'reviews/' + date(), {}],
    goal: () => ['post', 'goals', { name: 'Goal ' + upTo(9), target: amount() * 9, monthly: amount() }],
    save: (db) => ['patch', 'goals/' + idOf(db.goals), { add: amount() }],
    remember: (db) => ['post', 'hints', { words: 'words ' + upTo(20), cat: idOf(db.cats) }],
    forget: (db) => ['delete', 'hints/' + idOf(db.hints)],
  }
  const done = {}
  for (let step = 0; step < steps; step++) {
    const [name, make] = one(Object.entries(does))
    const device = one(devices)
    // The device looks first, like the apps do. The other one may be behind, and is told so.
    if (chance(0.9)) await device.sync()
    const before = device.db
    const [method, path, body] = make(before)
    const key = randomUUID()
    const what = `step ${step}: ${name} ${path} ${JSON.stringify(body)}`
    const options = { method: method.toUpperCase(), key, status: [200, 404, 409, 412, 422] }
    const answer = await device(path, body, options).catch((error) =>
      assert.fail(what + '\n' + error.message)
    )
    if (answer.error) {
      assert.equal(device.db, before, what)
      continue
    }
    done[name] = (done[name] ?? 0) + 1
    if (chance(0.15)) {
      // The answer got lost, and the phone sends the same again.
      const again = await device(path, body, { ...options, version: answer.meta.revision - 1, status: 200 })
      assert.equal(again.meta.replayed, true, what)
    }
    if (chance(0.25)) {
      await device('operations/' + key + '/undo', {})
      assert.deepEqual(sorted(device.db), sorted(before), 'taking back ' + what)
    }
  }
  assert.ok(Object.keys(done).length > 15, 'only ' + Object.keys(done))

  // Both devices, a new one, and the figures the server keeps by itself.
  const fresh = await signedIn(config, owner)
  await fresh('bootstrap')
  for (const device of devices) {
    await device.sync()
    assert.deepEqual(sorted(device.db), sorted(fresh.db))
  }
  const { db } = fresh
  const head = await store.ledgers.findOne({ state: 'active' }).lean()
  const total = (...types) =>
    db.rows.filter((x) => types.includes(x.type)).reduce((sum, x) => sum + x.amount, 0)
  assert.equal(head.entries, db.rows.length)
  assert.equal(Number(head.turnover), total('expense', 'income', 'salary', 'invest', 'borrow', 'repay'))
  const cash = 5000000 + total('salary', 'income', 'borrow') - total('expense', 'invest', 'repay')
  const debt = total('borrow') - total('repay')
  const now = summary(db, '2026-12-01', today)
  assert.deepEqual([now.cash, now.debt], [cash, debt])
  for (const loan of db.rows.filter((x) => x.type === 'borrow')) assert.ok(outstanding(db, loan) >= 0)
  const salaries = db.rows.filter((x) => x.type === 'salary').map((x) => x.date.slice(0, 7))
  assert.equal(new Set(salaries).size, salaries.length)

  // A backup of it brings back the same, and that can be taken back too.
  const { ledger } = await (
    await fetch(config.origin + '/api/v1/backups/export', { headers: fresh.headers() })
  ).json()
  assert.deepEqual(ledger, db)
  const { importId } = (await fresh('imports/validate', { ledger })).data
  await fresh('imports/' + importId + '/commit', { confirmed: true }, { status: 201 })
  assert.deepEqual(sorted(fresh.db), sorted(db))
})

test('of several things at the same moment, exactly one happens', async (t) => {
  const { config, owner, boss, store, messages, close } = await startTest({ codesPerAddress: 100 })
  t.after(close)
  const client = await signedIn(config, owner)
  await client('ledger', {}, { status: 201 })
  const headers = client.headers()
  const together = async (count, path, body, { method = 'POST', version, key, as = headers } = {}) => {
    const answers = await Promise.all(
      Array.from({ length: count }, async (_, i) => {
        const response = await fetch(config.origin + '/api/v1/' + path, {
          method,
          headers: {
            ...{ ...as, 'Content-Type': 'application/json', 'If-Match': `"${version}"` },
            'Idempotency-Key': key ?? randomUUID(),
          },
          body: JSON.stringify(typeof body === 'function' ? body(i) : body),
        })
        return { status: response.status, ...(await response.json()) }
      })
    )
    const good = answers.filter(({ status }) => status < 300)
    const bad = answers.filter(({ status }) => status >= 300).map(({ status }) => status)
    assert.ok(!bad.some((status) => status >= 500), path + ' ' + bad)
    return { good, bad }
  }
  const income = { type: 'income', amount: 700, date: today, time: '09:00' }
  const revision = async () => (await client('bootstrap')).meta.revision
  const rows = async () => (await client('bootstrap?since=')).data.ledger.rows.length

  await t.test('ten different saves', async () => {
    const { good, bad } = await together(10, 'entries', (i) => ({ ...income, amount: 100 + i }), {
      version: await revision(),
    })
    assert.deepEqual([good.length, new Set(bad)], [1, new Set([412])])
    assert.equal(await rows(), 1)
  })
  await t.test('the same save ten times', async () => {
    const { good } = await together(10, 'entries', income, { version: await revision(), key: randomUUID() })
    assert.equal(good.length, 10)
    assert.equal(await rows(), 2)
  })
  await t.test('taking back the same save', async () => {
    const key = randomUUID()
    await client('entries', { ...income, amount: 5 }, { key })
    const { good } = await together(6, 'operations/' + key + '/undo', {}, { version: await revision() })
    assert.equal(good.length, 1)
    assert.equal(await rows(), 2)
  })
  await t.test('restoring the same backup', async () => {
    const { data } = await client('imports/validate', { ledger: client.db })
    const path = 'imports/' + data.importId + '/commit'
    const { good } = await together(5, path, { confirmed: true }, { version: await revision() })
    assert.equal(good.length, 1)
    assert.equal(await store.ledgers.countDocuments({ state: 'active' }), 1)
    assert.equal(await rows(), 2)
  })
  await t.test('checking backups on several devices', async () => {
    const { ledger } = (await client('bootstrap?since=')).data
    const extra = Array.from({ length: 3000 }, (_, i) => ({ ...income, id: 'more' + i, note: '' }))
    const large = { ledger: { ...ledger, rows: [...ledger.rows, ...extra] } }
    const { good, bad } = await together(4, 'imports/validate', large, { version: await revision() })
    assert.ok(good.length >= 1 && bad.every((status) => status === 409), String(bad))
    // What was given up has left nothing behind.
    await clean(store)
    const known = (await store.ledgers.find().lean()).map(({ _id }) => _id)
    assert.equal(await store.entries.countDocuments({ ledger: { $nin: known } }), 0)
    assert.equal(await store.categories.countDocuments({ ledger: { $nin: known } }), 0)
  })
  await t.test('accounts for one address', async () => {
    const as = (await signedIn(config, boss)).headers()
    const details = { name: 'Twin', email: 'twin@example.test' }
    const { good, bad } = await together(6, 'admin/people', details, { as })
    assert.deepEqual([good.length, new Set(bad)], [1, new Set([409])])
    const { person, password } = good[0].data
    const twin = await signedIn(config, { email: person.email, password })
    const first = await together(4, 'me/first-password', (i) => ({ password: 'Chosen-password-' + i }), {
      method: 'PUT',
      as: twin.headers(),
    })
    assert.equal(first.good.length, 1)
    const changed = await together(
      5,
      `admin/people/${person.id}/access`,
      { on: false },
      {
        as,
        method: 'PUT',
        version: first.good[0].data.me.revision,
      }
    )
    assert.equal(changed.good.length, 1)
  })
  await t.test('codes for a forgotten password, the right code, and what it opens', async () => {
    const as = { 'X-Client': 'native' }
    const { good } = await together(6, 'auth/recovery', { email: owner.email }, { as })
    assert.equal(good.length, 6)
    for (let i = 0; i < 100 && !messages.length; i++) await new Promise((resolve) => setTimeout(resolve, 30))
    await new Promise((resolve) => setTimeout(resolve, 300))
    assert.equal(messages.length, 1)
    const { code } = messages[0]
    const checked = await together(4, 'auth/recovery/check', { email: owner.email, code }, { as })
    assert.equal(checked.good.length, 1)
    const { token } = checked.good[0].data
    const chosen = await together(
      4,
      'auth/recovery/complete',
      (i) => ({ token, password: 'New-password-' + i }),
      { as }
    )
    assert.equal(chosen.good.length, 1)
    // Every session from before has ended.
    await client('me', undefined, { status: 401 })
  })
})
