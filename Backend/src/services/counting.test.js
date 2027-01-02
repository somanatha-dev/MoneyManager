// What is counted about the use of the app. The promise of "Your privacy": nothing about the parts somebody uses until they
// say yes, only the last day for each, no number of people below five, and nobody's name on the super admin page.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { EventEmitter } = require('node:events')
const { addAccount, createClient, startTest } = require('../db/testStore')
const { requests } = require('../routes/contract')
const { fewest, parts, partsText } = require('../../../Frontend/src/domain/counted.js')
const { shift } = require('../../../Frontend/src/domain/model.js')
const { privacy } = require('../../../Frontend/src/domain/privacy.js')
const { add, flush, partOf, watchAnswers } = require('./counting')

const today = '2026-12-27'
const lunch = {
  type: 'expense',
  amount: 12000,
  cat: 'food',
  date: today,
  time: '10:00',
  note: 'Secret lunch',
}

async function start(t, options) {
  const server = await startTest(options)
  t.after(server.close)
  const { config, store, owner, boss } = server
  const signIn = async ({ email, password }) => {
    const client = createClient(config)
    await client('auth/sessions', { email, password }, { status: 201 })
    return client
  }
  const control = await signIn(boss)
  const person = await signIn(owner)
  await person('ledger', { opening: { start: '2026-11-01', opening: 0 } }, { status: 201 })
  const overview = async () => (await control('admin/overview')).data
  const user = () => store.users.findOne({ email: owner.email }).lean()
  const say = (counted, client = person) => client('me/preferences', { counted }, { method: 'PATCH' })
  return { ...server, control, person, overview, user, say, signIn }
}

test('every request that saves something belongs to a part, or is left out on purpose', () => {
  // Names of categories say too much about somebody, and the others only go with something else.
  const leftOut =
    /(categories|hints|settings\/reminder|operations|imports\/validate|ledger$|conversations|feedback|dismissals|insights|category$|icon$|read$|assistant\/settings)/
  const unknown = requests
    .filter(
      ({ free, method, path }) => !free && method !== 'get' && !/^\/(me|auth|admin|reports)\b/.test(path)
    )
    .filter(({ name, path }) => !partOf(name) && !leftOut.test(path))
  assert.deepEqual(
    unknown.map(({ name }) => name),
    []
  )
  const found = new Set(requests.map(({ name }) => partOf(name)).filter(Boolean))
  assert.deepEqual([...found].sort(), parts.map(({ id }) => id).sort())
  // "Your privacy" names every one of them, and who sees what.
  const { text } = privacy.find(({ title }) => title === 'What is counted')
  assert.ok(text.includes(partsText) && text.includes('Nothing, until you say yes'))
  for (const part of parts) assert.ok(partsText.includes(part.text), part.id)
})

test('the last day on which somebody used the app is known, and what they used only after a yes', async (t) => {
  const { person, overview, user, say, store } = await start(t)
  await person('entries', lunch)
  assert.deepEqual((await overview()).people, { all: 1, today: 1, week: 1, month: 1, yes: 0 })
  const before = await user()
  assert.equal(before.seen, today)
  assert.equal(before.used, undefined)

  await say(true)
  await person('entries', { ...lunch, amount: 300 })
  await person('goals', { name: 'Bike', target: 100000, by: '2027-06' }, { status: [200, 422] })
  const { people } = await overview()
  assert.equal(people.yes, 1)
  const { used } = await user()
  assert.equal(used.entries, today)
  assert.ok(Object.values(used).every((day) => day === today))

  // A no deletes it at once, also what was not written yet.
  await person('entries', { ...lunch, amount: 400 })
  await say(false)
  await flush(store, today)
  assert.equal((await user()).used, undefined)
  await person('entries', { ...lunch, amount: 500 })
  const after = await overview()
  assert.equal((await user()).used, undefined)
  assert.equal(after.people.yes, 0)
  assert.equal(after.parts, null)
})

test('the super admin is not one of the people, and sees no name, no note and no small number', async (t) => {
  const { control, overview, say, person, store, signIn, config } = await start(t)
  await control('admin/people')
  await say(true)
  await person('entries', lunch)
  const first = await overview()
  assert.equal(first.people.all, 1)
  // Even "nobody uses bills" would be about this one person.
  assert.equal(first.parts, null)
  assert.ok(!/Test owner|owner@|Secret|12000/.test(JSON.stringify(first)))

  for (let i = 2; i <= fewest; i++) {
    const who = { email: `p${i}@example.test`, password: 'Test-shop-1234' }
    await addAccount(store, { ...who, name: 'Person ' + i })
    const client = await signIn(who)
    await client('ledger', { opening: { start: '2026-11-01', opening: 0 } }, { status: 201 })
    await say(true, client)
    await client('entries', lunch)
    const { parts: used } = await overview()
    if (i < fewest) assert.equal(used, null)
    else assert.deepEqual([used.entries, used.bills], [fewest, 0])
  }
  const { people } = await overview()
  assert.deepEqual(people, { all: fewest, today: fewest, week: fewest, month: fewest, yes: fewest })
  // Whoever used it longer ago than a week is not part of it any more.
  const old = { seen: shift(today, -7), 'used.entries': shift(today, -7) }
  await store.users.updateOne({ email: 'p2@example.test' }, { $set: old })
  config.now = () => Date.parse('2026-12-27T17:00:00Z')
  const later = await overview()
  assert.equal(later.parts.entries, null)
  assert.deepEqual([later.people.today, later.people.week, later.people.month], [4, 4, 5])
})

test('a page that is only open does not count as use', async (t) => {
  const { store, user } = await start(t)
  await flush(store, today)
  const next = shift(today, 1)
  const answer = (more) => {
    const res = Object.assign(new EventEmitter(), { statusCode: 200 })
    const req = { method: 'GET', today: next, route: { path: '/ledger/changes' }, ...more }
    watchAnswers(store)(req, res, () => res.emit('finish'))
  }
  const me = await user()
  // A browser asks for news by itself.
  answer({ me, byItself: true })
  await flush(store, next)
  assert.equal((await user()).seen, today)
  answer({ me, byItself: false })
  await flush(store, next)
  assert.equal((await user()).seen, next)
})

test('the totals of a day: limits, wrong passwords, speed and what broke', async (t) => {
  const { config, control, overview, person, store, owner } = await start(t)
  const guess = createClient(config)
  for (let i = 0; i < 3; i++)
    await guess('auth/sessions', { email: owner.email, password: 'Wrong-guess-' + i }, { status: 401 })
  const report = { kind: 'crash', what: 'TypeError: x is not a function', place: ['a (b.js:1:2)'] }
  await person('reports', report, { status: 202 })
  await person('entries', lunch)
  const { days, speed, since, look } = await overview()
  assert.equal(since, today)
  const now = days.find(({ day }) => day === today)
  assert.deepEqual([now.active, now.refused, now.braked, now.failed], [1, 3, 0, 0])
  assert.ok(Object.values(speed).reduce((a, b) => a + b, 0) >= 5)
  assert.deepEqual(
    look.map(({ id }) => id),
    ['email', 'reports']
  )
  // The report carries the time of the real clock, and the test has one of its own.
  const broke = await store.counts.find({ 'broke.crash': 1 }).lean()
  assert.equal(broke.length, 1)

  config.email = () => 'ok'
  const [{ id }] = (await control('admin/reports')).data.reports
  await control('admin/reports/' + id, { state: 'solved' }, { method: 'PATCH' })
  assert.deepEqual((await overview()).look, [])
  add(store, today, 'refused', 60)
  assert.deepEqual((await overview()).look, [{ id: 'refused', count: 63 }])
})

test('somebody who uses up their own number counts once a day, however often they try', async (t) => {
  const { control, overview, person } = await start(t)
  await control('admin/rules', { number: 'reports', most: 1 }, { method: 'PATCH', version: 0 })
  const make = (from, status) => person('exports', { from, to: today, format: 'excel' }, { status })
  await make('2026-12-01', 201)
  await make('2026-12-02', 409)
  await make('2026-12-03', 409)
  const { limits } = await overview()
  assert.equal(limits.reports.reached, 1)
  assert.deepEqual([limits.answers.used, limits.answers.most, limits.answers.reached], [0, 100, 0])
})

test('weeks and days of before stay, as totals', async (t) => {
  const { overview, store } = await start(t)
  const expires = new Date(Date.now() + 86400000)
  await store.counts.create([
    { _id: '2026-12-13', active: 2, week: 6, month: 9, people: 9, expires },
    { _id: '2026-12-19', active: 1, week: 4, month: 9, people: 9, expires },
    { _id: '2026-12-20', active: 3, week: 7, month: 9, people: 9, full: { answers: 1 }, expires },
  ])
  const { days, weeks, since, look } = await overview()
  assert.equal(since, '2026-12-13')
  assert.deepEqual(
    days.map(({ day, active }) => [day, active]),
    [
      ['2026-12-13', 2],
      ['2026-12-19', 1],
      ['2026-12-20', 3],
      [today, 1],
    ]
  )
  // Monday to Sunday, by the last day that was counted.
  assert.deepEqual(weeks, [
    { from: '2026-12-07', active: 6 },
    { from: '2026-12-14', active: 7 },
    { from: '2026-12-21', active: 1 },
  ])
  assert.ok(!look.some(({ id }) => id === 'ai'))
  for (const ago of [1, 2, 3]) add(store, shift(today, -ago), 'full.answers')
  assert.ok((await overview()).look.some(({ id }) => id === 'ai'))
})

test('what cannot be written now is written the next time', async (t) => {
  const { store, person, say, user } = await start(t)
  await say(true)
  await flush(store, today)
  await person('entries', lunch)
  const { bulkWrite } = store.users
  store.users.bulkWrite = async () => {
    throw new Error('Not now.')
  }
  await assert.rejects(flush(store, today))
  store.users.bulkWrite = bulkWrite
  await store.counts.deleteMany({})
  await flush(store, today)
  assert.equal((await user()).used.entries, today)
  const { speed } = await store.counts.findById(today).lean()
  assert.ok(Object.values(speed).some((n) => n > 0))
})

test('the list of people says when and with what each of them used the app', async (t) => {
  const { config, control, owner, store, person } = await start(t)
  const phone = createClient(config, { app: 'android 2.0.1 (21)' })
  await phone('auth/sessions', { email: owner.email, password: owner.password }, { status: 201 })
  await flush(store, today)
  const find = async () => (await control('admin/people')).data.people.find(({ id }) => id === owner.id)
  const { seen, devices, app } = await find()
  assert.deepEqual([seen, devices, app], [today, 2, '2.0.1 (21)'])
  await person('auth/sessions', {}, { method: 'DELETE' })
  assert.equal((await find()).devices, 0)
})

test('somebody who asks for a review stands first', async (t) => {
  const { config, control, owner, overview, store } = await start(t)
  config.email = () => 'ok'
  const { revision } = (await control('admin/people/' + owner.id)).data
  await control(
    `admin/people/${owner.id}/stopped`,
    { kind: 'suspended', words: 'Too many' },
    { method: 'PUT', version: revision }
  )
  const review = { text: 'Please', at: new Date() }
  await store.users.updateOne({ email: owner.email }, { $set: { 'stopped.review': review } })
  const { look } = await overview()
  assert.deepEqual(look, [{ id: 'review', person: owner.id, name: 'Test owner' }])
})
