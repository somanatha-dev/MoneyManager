// What the database itself guarantees: types, limits, and an index behind every read.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { startTest } = require('../db/testStore')
const { connect } = require('../db')
const { clean } = require('../db/cleaner')
const { testAddress } = require('../db/address')
const { follow } = require('../../../Frontend/src/domain/sync.js')
const { demoBills, sample } = require('../../../Frontend/tests/fixtures/ledger.js')

test('storage', async (t) => {
  const { config, owner, store, close } = await startTest()
  t.after(close)
  let auth, revision, mark, db
  async function call(
    path,
    body,
    { method = body ? 'POST' : 'GET', key = randomUUID(), at = revision } = {}
  ) {
    const response = await fetch(config.origin + '/api/v1/' + path, {
      method,
      headers: {
        'X-Client': 'native',
        'Content-Type': 'application/json',
        'If-Match': '"' + at + '"',
        'Idempotency-Key': key,
        ...(auth ? { Authorization: 'Bearer ' + auth } : {}),
      },
      body: body && JSON.stringify(body),
    })
    const { data, meta, error } = await response.json()
    auth ??= data?.token
    if (meta?.mark) [revision, mark, db] = [meta.revision, meta.mark, follow(db, data)]
    return { status: response.status, data, meta, error }
  }
  const add = (fields, options) =>
    call('entries', { type: 'expense', cat: 'food', date: '2026-12-26', time: '10:00', ...fields }, options)
  await call('auth/sessions', { email: owner.email, password: owner.password })
  revision = 0
  assert.equal((await call('bootstrap')).data.ledger, null)
  assert.equal((await call('ledger/changes?since=x')).error.code, 'NO_LEDGER')
  const staged = await call('imports/validate', { ledger: { ...sample(), bills: demoBills() } })
  await call('imports/' + staged.data.importId + '/commit', { confirmed: true })
  const raw = { promoteLongs: false, promoteValues: false }

  await t.test('money, moments and links have exact types', async () => {
    await add({ amount: 12345, note: 'Types' })
    const entry = await store.entries.collection.findOne({ note: 'Types' }, raw)
    assert.equal(entry.amount._bsontype, 'Long')
    assert.equal(entry.level._bsontype, 'Int32')
    assert.equal(entry.ledger._bsontype, 'ObjectId')
    assert.equal(new Date(entry.at).toISOString(), '2026-12-26T04:30:00.000Z')
    const session = await store.sessions.collection.findOne({})
    assert.equal(session._id.buffer.length, 32)
    assert.equal((await store.users.findOne().lean()).password, undefined)
  })

  await t.test('the database refuses what the app should never send', async () => {
    const entries = store.entries.collection
    const { _id, ...good } = await entries.findOne({ note: 'Types' }, raw)
    const insert = (change) => entries.insertOne({ ...good, id: randomUUID(), ...change })
    for (const wrong of [
      { amount: 'x' },
      { amount: 1.5 },
      { amount: 0n },
      { type: 'gift' },
      { at: '2026-12-26' },
    ])
      await assert.rejects(insert(wrong), { code: 121 })
    await assert.rejects(entries.insertOne(good), { code: 11000 })
    const { ledger } = good
    const salary = await entries.findOne({ ledger, salaryMonth: new Date('2026-12-01') }, raw)
    await assert.rejects(entries.insertOne({ ...salary, _id: undefined, id: randomUUID() }), { code: 11000 })
    const ledgerDoc = await store.ledgers.collection.findOne({ state: 'active' }, raw)
    await assert.rejects(store.ledgers.collection.insertOne({ ...ledgerDoc, _id: undefined }), {
      code: 11000,
    })
    // Not by accident: the same documents are welcome once nothing is wrong with them.
    await insert({ rev: 1 }).then(({ insertedId }) => entries.deleteOne({ _id: insertedId }))
  })

  await t.test('a database from an earlier version takes the new rules', async () => {
    const { users, db } = store
    const { name } = users.collection
    const rules = async () => (await db.db.listCollections({ name }).toArray())[0].options.validator
    const older = await rules()
    older.$jsonSchema.properties.role.enum = ['Admin', 'Member']
    await db.db.command({ collMod: name, validator: older })
    await users.collection.dropIndex('role_1')
    const again = await connect(testAddress(), { prefix: name.slice(0, -'users'.length), pool: 2 })
    await again.db.close()
    assert.ok((await rules()).$jsonSchema.properties.role.enum.includes('Super admin'))
    assert.ok((await users.collection.indexes()).some(({ name, unique }) => name === 'role_1' && unique))
  })

  await t.test('a save writes only what changed', async () => {
    const { bulkWrite } = store.db
    let writes
    store.db.bulkWrite = function (list, options) {
      writes = list.map(({ model, name }) => model + ' ' + name)
      return bulkWrite.call(this, list, options)
    }
    await add({ amount: 777 })
    // The day was checked, so its month is written as well.
    assert.deepEqual(writes, ['Ledger updateOne', 'Entry insertOne', 'Operation insertOne'])
    await call('reviews/2026-12-26', {}, { method: 'PUT' })
    await add({ amount: 778 })
    assert.deepEqual(writes, [
      'Ledger updateOne',
      'Entry insertOne',
      'Review updateOne',
      'Operation insertOne',
    ])
    await call('entries/' + db.rows.at(-1).id, null, { method: 'DELETE' })
    assert.deepEqual(writes, [
      'Ledger updateOne',
      'Entry deleteOne',
      'Removal insertOne',
      'Operation insertOne',
    ])
    store.db.bulkWrite = bulkWrite
  })

  await t.test('the totals on the ledger stay true', async () => {
    await add({ amount: 5000 })
    await call('entries/' + db.rows.at(-1).id, { amount: 7000 }, { method: 'PATCH' })
    const { meta } = await call('entries/' + db.rows.at(-1).id, null, { method: 'DELETE' })
    await call('operations/' + meta.operation + '/undo', {})
    const { entries, turnover } = await store.ledgers.findOne({ state: 'active' }).lean()
    assert.equal(entries, db.rows.length)
    assert.equal(
      Number(turnover),
      db.rows.reduce((sum, row) => sum + row.amount, 0)
    )
  })

  await t.test('another device catches up from an old mark, deletions included', async () => {
    const [then, old] = [mark, structuredClone(db)]
    await add({ amount: 111 })
    await call('entries/' + old.rows[5].id, null, { method: 'DELETE' })
    await call('categories', { name: 'Toys', level: 1 })
    await call('bills/example0/pause', {})
    await call('reviews/2026-12-22', {}, { method: 'PUT' })
    await call('settings/reminder', { reminder: '21:00', enabled: false }, { method: 'PUT' })
    const mine = structuredClone(db)
    const { data } = await call('ledger/changes?since=' + then)
    assert.equal(data.ledger, undefined)
    assert.deepEqual(follow(old, data), mine)
    assert.deepEqual((await call('ledger/changes?since=')).data.ledger, mine)
    // Deletions are only remembered for so long, so a very old mark reads everything.
    const [id, rev] = then.split('.')
    assert.ok((await call('ledger/changes?since=' + [id, rev, '20260101'].join('.'))).data.ledger)
  })

  await t.test('sending the same save twice at once saves it once', async () => {
    const [key, at, count] = [randomUUID(), revision, db.rows.length]
    const both = await Promise.all([1, 2, 3].map(() => add({ amount: 4242 }, { key, at })))
    assert.deepEqual(
      both.map((x) => x.status),
      [200, 200, 200]
    )
    assert.equal(db.rows.length, count + 1)
    assert.equal((await call('ledger/changes?since=')).data.ledger.rows.length, count + 1)
  })

  await t.test('an app can name its new records, but never reuse a name', async () => {
    const id = randomUUID()
    await add({ id, amount: 640 })
    assert.equal(db.rows.at(-1).id, id)
    const twice = await add({ id, amount: 650, allowDuplicate: true })
    assert.deepEqual([twice.status, twice.error.code], [409, 'CONFLICT'])
    const next = randomUUID()
    await call('bills/example1/end', {})
    await call('bills/example0/pause', {})
    const { status } = await call('bills/example0/resume', { id: next, start: '2027-01-05' })
    assert.equal(status, 200)
    assert.equal(db.bills.at(-1).id, next)
    assert.equal(db.bills.at(-1).group, 'example0')
    const start = await call('bootstrap?since=' + mark)
    assert.deepEqual([start.data.me.name, start.data.ledger], [owner.name, undefined])
  })

  await t.test('every read has an index and looks at nothing it does not return', async () => {
    const ledger = (await store.ledgers.findOne({ state: 'active' }).lean())._id
    const user = (await store.users.findOne().lean())._id
    const loan = db.rows.find((row) => row.type === 'borrow').id
    const at = { $gte: new Date('2026-12-19'), $lt: new Date('2026-12-20') }
    const reads = {
      everything: store.entries.find({ ledger, rev: { $gt: 0 } }).sort({ rev: 1, _id: 1 }),
      news: store.entries.find({ ledger, rev: { $gt: revision - 1 } }).sort({ rev: 1, _id: 1 }),
      'one entry': store.entries.find({ $or: [{ ledger, id: loan }] }),
      'a loan': store.entries.find({
        $or: [
          { ledger, id: loan },
          { ledger, loan },
        ],
      }),
      'who lent money': store.entries.find({ ledger, type: 'borrow' }).select('note'),
      'the salary': store.entries.find({ $or: [{ ledger, salaryMonth: new Date('2026-12-01') }] }),
      'a bill': store.entries.find({ $or: [{ ledger, 'bill.group': 'example0' }] }),
      earliest: store.entries.find({ ledger }).sort({ at: 1 }).limit(1),
      'a day': store.entries.find({ $or: [{ ledger, at }] }),
      categories: store.categories.find({ ledger }),
      bills: store.bills.find({ ledger }),
      reviews: store.reviews.find({ ledger, month: { $in: [new Date('2026-12-01')] } }),
      removals: store.removals.find({ ledger, rev: { $gt: 1 } }),
      'own ledger': store.ledgers.find({ owner: user, state: 'active' }),
      'to clean': store.ledgers.find({ expires: { $lt: new Date() }, state: { $ne: 'active' } }),
      'a save': store.operations.find({ owner: user, key: 'x' }),
      email: store.users.find({ email: owner.email }),
      'the super admin': store.users.find({ role: 'Super admin' }),
      'accounts to erase': store.users.find({ removed: { $lt: new Date() } }),
      'what happened to someone': store.audit.find({ target: user }).sort({ at: -1 }),
      'sign out everywhere': store.sessions.find({ user }),
      'a device that comes back': store.devices.find({ user, secret: Buffer.alloc(32) }),
      'all devices': store.devices.find({ user }),
    }
    for (const [name, query] of Object.entries(reads)) {
      const { queryPlanner, executionStats: stats } = await query.lean().explain('executionStats')
      const plan = JSON.stringify(queryPlanner.winningPlan)
      assert.doesNotMatch(plan, /COLLSCAN/, name)
      if (['everything', 'news', 'earliest'].includes(name)) assert.doesNotMatch(plan, /"SORT"/, name)
      assert.ok(stats.totalDocsExamined <= stats.nReturned, name + ' ' + stats.totalDocsExamined)
    }
  })

  await t.test('trying a backup again and again does not fill the database', async () => {
    const kept = structuredClone(db)
    const check = async () => (await call('imports/validate', { ledger: kept })).data.importId
    const confirm = async () => call('imports/' + (await check()) + '/commit', { confirmed: true })
    for (let i = 0; i < 3; i++) await check()
    await confirm()
    const { meta } = await confirm()
    await check()
    // The one in use, the one that Undo brings back, and the one that waits to be confirmed.
    const states = (await store.ledgers.find().lean()).map(({ state }) => state)
    assert.deepEqual(states.sort(), ['active', 'retired', 'staged'])
    assert.equal(await store.entries.countDocuments(), 3 * kept.rows.length)
    await call('operations/' + meta.operation + '/undo', {})
    assert.deepEqual(db, kept)
    await store.ledgers.updateMany({ state: 'staged' }, { $set: { expires: new Date(0) } })
    await clean(store)
  })

  await t.test('a backup that another device overtakes leaves nothing behind', async () => {
    const ledger = structuredClone(db)
    const { collection } = store.entries
    const insert = collection.insertMany.bind(collection)
    const began = Promise.withResolvers()
    const overtaken = Promise.withResolvers()
    // The first one stops in the middle, until the second one is complete.
    const slow = async (...args) => {
      began.resolve()
      await overtaken.promise
      return insert(...args)
    }
    t.mock.method(collection, 'insertMany', slow, { times: 1 })
    const first = call('imports/validate', { ledger })
    await began.promise
    const second = await call('imports/validate', { ledger })
    overtaken.resolve()
    assert.deepEqual([(await first).error?.code, second.status], ['IMPORT_EXPIRED', 200])
    const known = (await store.ledgers.find().lean()).map(({ _id }) => _id)
    for (const name of ['entries', 'categories', 'bills', 'reviews'])
      assert.equal(await store[name].countDocuments({ ledger: { $nin: known } }), 0, name)
    await store.ledgers.updateMany({ state: 'staged' }, { $set: { expires: new Date(0) } })
    await clean(store)
  })

  await t.test('a replaced ledger can come back, and is cleaned away later', async () => {
    const kept = structuredClone(db)
    const { data } = await call('imports/validate', { ledger: { ...sample(), bills: [] } })
    const { meta } = await call('imports/' + data.importId + '/commit', { confirmed: true })
    assert.equal(db.bills.length, 0)
    await call('operations/' + meta.operation + '/undo', {})
    assert.deepEqual(db, kept)
    await clean(store)
    assert.equal(await store.ledgers.countDocuments(), 2)
    await store.ledgers.updateMany({ state: 'retired' }, { $set: { expires: new Date(0) } })
    await clean(store)
    const [left] = await store.ledgers.find().lean()
    assert.equal(await store.ledgers.countDocuments(), 1)
    assert.equal(await store.entries.countDocuments({ ledger: { $ne: left._id } }), 0)
    assert.deepEqual((await call('ledger/changes?since=')).data.ledger, kept)
  })
})
