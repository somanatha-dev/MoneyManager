// Switches and limits, checked where they count: at the requests of the person they are for.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { startTest, createClient, join } = require('../db/testStore')
const { reply } = require('../ai/fake')
const { clock } = require('../../../Frontend/src/domain/model.js')
const { sample } = require('../../../Frontend/tests/fixtures/ledger.js')

const password = 'Test-' + randomUUID()
const day = 86400000
const evening = Date.parse('2026-12-27T16:00:00Z')
/** Only the AI can answer these, and each is another question. */
const things = ['rivers', 'mountains', 'trains', 'music', 'rain', 'books', 'birds', 'chess', 'stars']
const open = (n) => `Write me a poem about ${things[n]}`

async function stage(t, { ai = true, ...options } = {}) {
  const answers = {
    chat: () => ({
      ...{ topic: 'open', period: 'none', category: 'none', priority: 'none' },
      ...{ calculations: [], sentences: [{ text: 'A quiet month.', certain: true }], follow: [] },
    }),
    name: () => ({ category: 'Fruit', icon: 'paw' }),
  }
  const test = await startTest({
    ...{ answers, questionsPerMinute: 1000, exportsPerHour: 1000, changesBySuper: 1000 },
    ...options,
  })
  t.after(test.close)
  const { config, store } = test

  const signIn = async (email, password) => {
    const client = createClient(config)
    await client('auth/sessions', { email, password }, { status: 201 })
    return client
  }
  const boss = await signIn(test.boss.email, test.boss.password)
  const ids = {}
  const people = {}
  for (const name of ['Asha', 'Ravi']) {
    people[name] = createClient(config)
    ids[name] = (await join(boss, people[name], { name, email: name + '@example.test', password })).id
    const { data } = await people[name]('imports/validate', { ledger: sample() }, { version: 0 })
    await people[name]('imports/' + data.importId + '/commit', { confirmed: true }, { status: 201 })
    if (ai) await people[name]('assistant/settings', { on: true, cloud: true }, { method: 'PATCH' })
  }
  const pathOf = (name) => (name ? `admin/people/${ids[name]}/rules` : 'admin/rules')
  const rules = async (name) => (await boss(pathOf(name))).data
  /** A tap of the super admin, for everyone or for one person. */
  async function set(name, body, status = 200) {
    const version = (await rules(name)).revision
    const { data, error } = await boss(pathOf(name), body, { method: 'PATCH', version, status })
    return data ?? error
  }
  const state = async (name) => (await people[name]('assistant')).data
  const ask = async (name, question) =>
    (await people[name]('assistant/turns', { key: randomUUID(), question })).data.turn.answer
  const calls = (task) => test.groq.calls.filter((call) => call.task === task).length
  return { ...test, signIn, boss, people, ids, pathOf, rules, set, state, ask, calls }
}
const left = ({ left }, number) => left[number].left

test('a switch for everyone or for one person', async (t) => {
  const { people, set, state, ask, calls, rules, config, boss, ids } = await stage(t)
  const { Asha, Ravi } = people

  await t.test('at first everything is on, with the numbers from the start', async () => {
    assert.deepEqual(await rules(), {
      ...{ revision: 0, off: {}, most: {}, total: {} },
      ...{ used: { answers: 0, help: 0 }, people: [] },
    })
    const { cloud, left } = await state('Asha')
    assert.deepEqual(cloud, { ready: true, reason: '' })
    assert.deepEqual(left.answers, { most: 5, left: 5, next: '2026-12-28' })
  })

  await t.test('off for everyone: nothing is sent, and it says so', async () => {
    await set('', { switch: 'ai', on: false, until: '2026-12-29' })
    for (const name of ['Asha', 'Ravi']) {
      const { cloud } = await state(name)
      assert.deepEqual(cloud, { ready: false, reason: 'switched', by: 'all', until: '2026-12-29' })
    }
    const answer = await ask('Asha', open(1))
    assert.match(answer.text[0], /switched off/)
    // Questions that the app answers by itself go on as before, and nobody waits for an explanation that will not come.
    const plain = await ask('Asha', 'How much did I spend this month?')
    assert.ok(plain.metrics.length && plain.explain !== 'wait' && !plain.notice)
    const named = await Asha('assistant/category', { text: 'dragonfruit' })
    assert.deepEqual(named.data, { cat: null, problem: 'switched' })
    assert.equal(calls('chat') + calls('name'), 0)
  })

  await t.test('on the day it is on again by itself', async () => {
    config.now = () => evening + 2 * day
    // They signed in two days ago, which is still fine.
    assert.equal((await state('Asha')).cloud.ready, true)
    assert.deepEqual((await rules()).off, {})
    config.now = () => evening
    assert.equal((await state('Asha')).cloud.ready, false)
  })

  await t.test('switching it on for everyone leaves one person as they were', async () => {
    await set('Ravi', { switch: 'ai', on: false })
    await set('', { switch: 'ai', on: true })
    assert.equal((await state('Asha')).cloud.ready, true)
    assert.deepEqual((await state('Ravi')).cloud, { ready: false, reason: 'switched', by: 'own' })
    const { people: different } = await rules()
    assert.deepEqual(
      different.map(({ id, off }) => [id, off]),
      [[ids.Ravi, { ai: {} }]]
    )
    await set('Ravi', { switch: 'ai', on: true })
    assert.deepEqual((await rules()).people, [])
  })

  await t.test('reports are off, and the page knows until when', async () => {
    await set('', { switch: 'reports', on: false, until: '2027-01-03' })
    const { data } = await Asha('exports')
    assert.deepEqual([data.left, data.off], [0, { by: 'all', until: '2027-01-03' }])
    const wanted = { from: '2026-12-01', to: '2026-12-27', format: 'excel' }
    const { error } = await Asha('exports', wanted, { status: 403 })
    assert.equal(error.code, 'SWITCHED_OFF')
    assert.equal(error.message, 'Reports as files are switched off until Sunday 3 January.')
    // Records are always theirs, whatever is off.
    await Asha('backups/export')
    await Asha('entries', { type: 'income', amount: 100, date: '2026-12-27', time: '10:00' })
    await set('', { switch: 'reports', on: true })
    assert.equal((await Asha('exports')).data.off, undefined)
  })

  await t.test('while AI is off, a report is written without it', async () => {
    await set('Ravi', { switch: 'ai', on: false })
    await Ravi('exports', { from: '2026-12-01', to: '2026-12-27', format: 'excel' }, { status: 201 })
    assert.equal(calls('report'), 0)
    await Asha('exports', { from: '2026-12-01', to: '2026-12-27', format: 'excel' }, { status: 201 })
    assert.equal(calls('report') > 0, true)
  })

  await t.test('whoever it is about reads it in their own history, and everybody in none', async () => {
    const mine = (await Ravi('me/history')).data.events
    assert.deepEqual([mine[0].action, mine[0].detail], ['rule', 'AI: off'])
    assert.ok(!(await Asha('me/history')).data.events.some(({ action }) => action === 'rule'))
    const { events } = (await boss('admin/history')).data
    const first = events.findLast(({ action }) => action === 'rule')
    assert.deepEqual([first.name, first.by, first.detail], ['Everyone', '', 'AI: off until 29 December'])
  })
})

test('a number that is used up', async (t) => {
  const { people, set, state, ask, calls, rules, groq, config, store, boss, pathOf } = await stage(t)
  const { Asha } = people

  await t.test('each account has its own', async () => {
    await set('', { number: 'answers', most: 2 })
    assert.match((await ask('Asha', open(1))).text[0], /quiet month/)
    assert.equal(left(await state('Asha'), 'answers'), 1)
    await ask('Asha', open(2))
    const answer = await ask('Asha', open(3))
    assert.match(answer.text[0], /all your AI answers for today.*tomorrow/)
    assert.equal(calls('chat'), 2)
    assert.equal(left(await state('Asha'), 'answers'), 0)
    assert.equal(left(await state('Ravi'), 'answers'), 2)
    // Plain questions never count.
    assert.ok((await ask('Asha', 'How much did I spend this month?')).metrics.length)
  })

  await t.test('more for one person counts at once, and only for them', async () => {
    await set('Asha', { number: 'answers', most: 4 })
    assert.deepEqual((await state('Asha')).left.answers, { most: 4, left: 2, next: '2026-12-28' })
    assert.match((await ask('Asha', open(3))).text[0], /quiet month/)
    const { used } = await rules('Asha')
    assert.deepEqual(used, { answers: 3, help: 0, reports: 0 })
    // Fewer than are used already is nothing left, and never less than nothing.
    await set('Asha', { number: 'answers', most: 1 })
    assert.deepEqual((await state('Asha')).left.answers, { most: 1, left: 0, next: '2026-12-28' })
    await set('Asha', { number: 'answers', most: null })
    assert.equal((await state('Asha')).left.answers.most, 2)
  })

  await t.test('everybody together has a number too', async () => {
    await set('', { number: 'answers', total: 4 })
    assert.match((await ask('Ravi', open(1))).text[0], /quiet month/)
    assert.match((await ask('Ravi', open(2))).text[0], /Today’s AI limit is reached/)
    // What was refused is not counted against the person.
    assert.equal(left(await state('Ravi'), 'answers'), 1)
    assert.deepEqual((await rules()).used, { answers: 4, help: 0 })
  })

  await t.test('tomorrow it begins again', async () => {
    config.now = () => evening + day
    assert.equal(left(await state('Asha'), 'answers'), 2)
    assert.match((await ask('Asha', open(4))).text[0], /quiet month/)
    config.now = () => evening
  })

  await t.test('of many at the same moment only the right number gets one', async () => {
    const { take } = require('./allowed')
    const { _id } = await store.users.findOne({ name: 'Ravi' }).lean()
    const today = '2026-12-30'
    await set('', { number: 'help', most: 7 })
    await set('', { number: 'help', total: 10 })
    const tries = (user) =>
      Array.from({ length: 20 }, () => take(store, { me: { _id: user }, today }, 'help'))
    // The first ones of a day make the document that counts, and none of them is refused for it.
    const early = { me: { _id }, today: '2026-12-29' }
    const first = await Promise.all(Array.from({ length: 7 }, () => take(store, early, 'help')))
    assert.ok(first.every(({ problem }) => !problem))
    assert.equal((await take(store, early, 'help')).problem, 'person')
    const all = await Promise.all([
      ...tries(_id),
      ...tries((await store.users.findOne({ name: 'Asha' }))._id),
    ])
    const got = all.filter(({ problem }) => !problem)
    // Never more than allowed. A few may be refused because somebody gave one back a moment later.
    assert.ok(got.length <= 10 && got.length >= 7, String(got.length))
    const { used } = await store.usage.findById(`help ${today} all`).lean()
    assert.equal(used, got.length)
    for (const { giveBack } of got) await giveBack()
    const rest = await store.usage.find({ from: today }).lean()
    assert.deepEqual(
      rest.map(({ used }) => used),
      [0, 0, 0]
    )
  })

  await t.test('suggestions have a number of their own', async () => {
    await set('', { number: 'help', total: null })
    await set('', { number: 'help', most: 1 })
    const name = async (text) => (await Asha('assistant/category', { text })).data
    // The same once more is not asked again, so it is free.
    for (const text of ['dragonfruit', 'dragonfruit'])
      assert.deepEqual([await name(text), calls('name')], [{ cat: 'fruit' }, 1])
    assert.deepEqual(await name('starfruit'), { cat: null, problem: 'person' })
  })

  await t.test('two changes at once: one wins, and the other reads what it is now', async () => {
    const { revision } = await rules()
    const change = (most) =>
      boss(
        pathOf(''),
        { number: 'reports', most },
        { method: 'PATCH', version: revision, status: [200, 412] }
      )
    const both = await Promise.all([change(3), change(4)])
    assert.equal(both.filter(({ data }) => data).length, 1)
    assert.equal((await rules()).revision, revision + 1)
  })

  // Last, because the AI is left alone for a while after this.
  await t.test('what brought nothing is not counted', async () => {
    await set('', { number: 'answers', total: null })
    await set('', { number: 'answers', most: 50 })
    const { chat } = groq.answers
    const before = (await rules('Ravi')).used.answers
    for (const broken of [() => reply(500, {}), () => undefined, () => ({ nonsense: true })]) {
      groq.answers.chat = broken
      assert.ok(!/quiet month/.test((await ask('Ravi', open(8))).text[0]))
    }
    assert.equal((await rules('Ravi')).used.answers, before)
    groq.answers.chat = chat
  })
})

test('what cannot be', async (t) => {
  const { people, set, rules, boss, ids, store } = await stage(t, { ai: false })
  for (const body of [
    { switch: 'entries', on: false },
    { switch: 'ai' },
    { switch: 'ai', on: true, until: '2026-12-29' },
    { switch: 'ai', on: false, until: '2026-12-27' },
    { switch: 'ai', on: false, until: '2029-01-01' },
    { number: 'answers', most: 0 },
    { number: 'answers', most: 51 },
    { number: 'answers', most: 1.5 },
    { number: 'answers', total: 201 },
    { number: 'reports', total: 3 },
    { number: 'answers', most: 3, total: 3 },
    { number: 'constructor', most: 3 },
    {},
  ])
    assert.equal((await set('', body, 422)).code, 'INVALID', JSON.stringify(body))
  assert.equal((await set('Asha', { number: 'answers', total: 20 }, 422)).code, 'INVALID')
  assert.deepEqual([(await rules()).revision, (await rules('Asha')).revision], [0, 0])
  // Only the super admin, and only about those who are there.
  for (const path of ['admin/rules', `admin/people/${ids.Ravi}/rules`, `admin/people/${ids.Asha}/rules`])
    for (const [body, method] of [
      [null, 'GET'],
      [{ switch: 'ai', on: false }, 'PATCH'],
    ])
      assert.equal((await people.Asha(path, body, { method, status: 403 })).error.code, 'ADMIN_ONLY')
  for (const id of ['b'.repeat(24), 'all', String((await store.users.findOne({ role: 'Super admin' }))._id)])
    await boss(`admin/people/${id}/rules`, { switch: 'ai', on: false }, { method: 'PATCH', status: 404 })
  assert.equal(await store.rules.countDocuments(), 0)
})

test('a change needs no password, and what was counted is gone after some weeks', async (t) => {
  const { store, boss, set, people } = await stage(t)
  await store.sessions.updateMany({}, { $set: { created: new Date(Date.now() - 3600000) } })
  await set('', { number: 'answers', most: 9 })
  const { error } = await boss('admin/people', { name: 'X', email: 'x@example.test' }, { status: 403 })
  assert.equal(error.code, 'REAUTH')
  await people.Asha('assistant/turns', { key: randomUUID(), question: open(1) })
  const kept = await store.usage.find().lean()
  assert.equal(kept.length, 2)
  for (const { expires, ...rest } of kept) {
    const last = clock(expires.getTime()).slice(0, 10)
    assert.ok(last > '2027-01-25' && last < '2027-02-05', last)
    assert.ok(!JSON.stringify(rest).includes('poem'))
  }
  const indexes = await store.usage.collection.indexes()
  assert.ok(indexes.some(({ expireAfterSeconds }) => expireAfterSeconds === 0))
})
