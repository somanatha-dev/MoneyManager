// The rules for backups. Making and restoring one needs Docker, see README.md in this folder.
require('../Backend/src/ai/guard')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { startTest, createClient } = require('../Backend/src/db/testStore')
const { sample, demoBills } = require('../Frontend/tests/fixtures/ledger.js')
const { checkBackup, fewer } = require('./check')
const { tooOld } = require('./files')
const { renew } = require('./renew')
const { databaseOf, explain, withoutDatabase } = require('./tools')

const called = (day, end = '', time = '2100') => `moneymanager-${day}T${time}${end}.archive.gz.age`
const dayAfter = (day, n) => new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10)

test('after a year and a half there is one for each of 7 days, 4 weeks and 12 months', () => {
  let files = ['last.json', 'backup.log', 'moneymanager-2027-01-01T2100.part']
  const others = files.length
  for (let n = 0; n < 550; n++) {
    files.push(called(dayAfter('2027-01-01', n)))
    const old = new Set(tooOld(files))
    files = files.filter((name) => !old.has(name))
  }
  const days = files.slice(others).map((name) => name.slice(13, 23))
  // The last day is Monday, 3 July 2028.
  assert.deepEqual(
    days.slice(-7),
    [27, 28, 29, 30, 31, 32, 33].map((n) => dayAfter('2028-05-31', n))
  )
  assert.deepEqual(days.slice(-9, -7), ['2028-06-18', '2028-06-25'])
  assert.deepEqual(days.slice(0, 3), ['2027-08-31', '2027-09-30', '2027-10-31'])
  assert.equal(new Set(days.map((day) => day.slice(0, 7))).size, 12)
  assert.equal(files.slice(0, others).join(), 'last.json,backup.log,moneymanager-2027-01-01T2100.part')
})

test('a computer that was off for a year deletes nothing at once, and all backups of a day stay together', () => {
  const before = ['2026-01-10', '2026-01-11', '2026-01-12'].map((day) => called(day))
  const today = ['0915', '1430', '2100'].map((time) => called('2027-01-20', '', time))
  assert.deepEqual(tooOld([...before, ...today]), [])
})

test('a backup with a problem never takes the place of a good one', () => {
  const good = called('2027-01-31')
  const bad = called('2027-01-31', '-problem', '2200')
  const later = Array.from({ length: 40 }, (_, n) => called(dayAfter('2027-02-01', n)))
  const gone = tooOld([good, bad, ...later])
  assert.ok(gone.includes(bad))
  assert.ok(!gone.includes(good))
})

test('it says when there is suddenly less, and not when somebody deletes an entry', () => {
  const last = { people: 5, ledgers: 4, entries: 1000 }
  assert.deepEqual(fewer(null, last), [])
  assert.deepEqual(fewer(last, { people: 6, ledgers: 4, entries: 990 }), [])
  assert.match(fewer(last, { people: 4, ledgers: 4, entries: 990 }).join(), /^Only 4 people\. There were 5/)
  assert.equal(fewer(last, { people: 5, ledgers: 3, entries: 499 }).length, 2)
})

test('an address needs the name of a database, and nothing that is said ever shows its password', () => {
  const user = 'backup:hidden-word@'
  const atlas = `mongodb+srv://${user}one.invalid/money?retryWrites=true`
  assert.equal(databaseOf(atlas), 'money')
  for (const uri of [
    '',
    undefined,
    `mongodb+srv://${user}one.invalid/?w=1`,
    `mongodb://${user}one.invalid/admin`,
  ])
    assert.throws(() => databaseOf(uri), /needs the name of the database/)
  assert.equal(withoutDatabase(atlas), `mongodb+srv://${user}one.invalid/?retryWrites=true`)
  // The user is looked up in the database of the address, unless it names another one.
  assert.equal(
    withoutDatabase(`mongodb://${user}a:1,b:2/money`),
    `mongodb://${user}a:1,b:2/?authSource=money`
  )
  const named = `mongodb://${user}a:1/money?authSource=admin&tls=true`
  assert.equal(withoutDatabase(named), named.replace('/money', '/'))
  assert.equal(withoutDatabase('mongodb://127.0.0.1:1/money'), 'mongodb://127.0.0.1:1/')
  assert.equal(explain(`Failed: something new at ${atlas} today`), 'Failed: something new at (address) today')
  for (const [said, meant] of [
    ['server selection error: { Last error: remote error: tls: internal error }', /Network Access/],
    ['connection() error: auth error: sasl conversation error', /user name or the password/],
    ['MongoServerError: Authentication failed.', /user name or the password/],
    ['not authorized on money to execute command { listCollections: 1 }', /rights/],
    ['lookup _mongodb._tcp.one.invalid on 127.0.0.11:53: no such host', /online/],
  ])
    assert.match(explain(said + ' ' + atlas), meant)
})

test('ledgers', async (t) => {
  const { config, owner, store, close } = await startTest()
  t.after(close)
  const now = '2026-12-27T21:30:00.000Z'
  const phone = createClient(config)
  await phone('auth/sessions', { email: owner.email, password: owner.password }, { status: 201 })
  const staged = await phone('imports/validate', { ledger: { ...sample(), bills: demoBills() } })
  await phone('imports/' + staged.data.importId + '/commit', { confirmed: true }, { status: 201 })
  const lunch = { type: 'expense', cat: 'food', level: 0, amount: 12345, date: '2026-12-26', time: '10:00' }
  await phone('entries', { ...lunch, note: 'Secret lunch' })
  const count = phone.db.rows.length
  // Keeps the exact types, so that a document can be put back as it was.
  const raw = { promoteLongs: false, promoteValues: false }

  await t.test('a good backup is counted and has no problems', async () => {
    assert.deepEqual(await checkBackup(store, now), { people: 2, ledgers: 1, entries: count, problems: [] })
  })

  await t.test('whatever is missing or changed is found, and none of it is told', async () => {
    const { entries, ledgers, users, categories } = store
    const damaged = async (collection, filter, update, expected) => {
      const before = await collection.collection.findOne(filter, raw)
      if (update) await collection.collection.updateOne(filter, update, { bypassDocumentValidation: true })
      else await collection.collection.deleteOne(filter)
      const { problems } = await checkBackup(store, now)
      await collection.collection.replaceOne({ _id: before._id }, before, { upsert: true })
      assert.match(problems.join('\n'), expected)
      // The id of a ledger says nothing about anybody, but at some times of the day it has "123" in it as well.
      assert.doesNotMatch(problems.join('\n').replace(/\b[0-9a-f]{24}\b/g, ''), /Secret|lunch|food|123/i)
    }
    const entry = { note: 'Secret lunch' }
    await damaged(entries, entry, null, /instead of/)
    await damaged(entries, entry, { $set: { amount: 5n } }, /do not add up/)
    await damaged(entries, entry, { $set: { at: new Date('2027-05-05') } }, /entry date and time/)
    await damaged(entries, entry, { $set: { level: 7 } }, /something at rows\.\d+\.level is not allowed/)
    await damaged(ledgers, { state: 'active' }, { $inc: { entries: 1 } }, /instead of/)
    await damaged(categories, { id: 'food' }, null, /category/)
    await damaged(users, { email: owner.email }, null, /its person is missing/)
    assert.deepEqual((await checkBackup(store, now)).problems, [])
  })

  await t.test('after a restore, a phone that knows too much reads everything again', async () => {
    // The backup is from now. Afterwards the phone saves two more, and then the restore takes them away.
    const { ledgers, entries } = store
    const [head] = await ledgers.collection.find({ state: 'active' }, raw).toArray()
    for (const note of ['Lost one', 'Lost two'])
      await phone('entries', { ...lunch, note, allowDuplicate: true })
    await entries.collection.deleteMany({ note: /^Lost/ })
    await ledgers.collection.replaceOne({ _id: head._id }, head)
    await renew(store)
    // The same number of changes again, on the website. The phone has the version of the database once more.
    const website = createClient(config)
    await website('auth/sessions', { email: owner.email, password: owner.password }, { status: 201 })
    await website('bootstrap')
    for (const note of ['New one', 'New two'])
      await website('entries', { ...lunch, note, allowDuplicate: true })
    const { data } = await phone.sync()
    assert.ok(data.ledger, 'everything was sent')
    assert.deepEqual(phone.db, website.db)
    assert.ok(!phone.db.rows.some((row) => row.note.startsWith('Lost')))
    assert.deepEqual((await checkBackup(store, now)).problems, [])
  })
})
