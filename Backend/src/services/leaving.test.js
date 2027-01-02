// Deleting one's own account: who may, what it takes, that all of it comes back within 30 days, and that nothing is left
// afterwards.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { Types } = require('mongoose')
const models = require('../models')
const { eraseAccount, eraseAccounts } = require('../db/cleaner')
const { createClient, join, startTest } = require('../db/testStore')
const { createMessages } = require('./messages')
const { sample } = require('../../../Frontend/tests/fixtures/ledger.js')

const base = 'admin/people'
const day = 86400000
/** A server with its super admin, and a member with a year of entries. */
async function stage(t, more) {
  const test = await startTest(more)
  t.after(test.close)
  const { config, store } = test
  const boss = createClient(config)
  await boss('auth/sessions', { email: test.boss.email, password: test.boss.password }, { status: 201 })
  const mira = { name: 'Mira', email: 'mira@example.test', password: 'Test-' + randomUUID() }
  const phone = createClient(config)
  mira.id = (await join(boss, phone, mira)).id
  const signIn = (who = mira, status = 201) => {
    const client = createClient(config)
    const { email, password } = who
    return client('auth/sessions', { email, password }, { status }).then(() => client)
  }
  const leave = (client, body = { password: mira.password }, status = 200) =>
    client('me', body, { method: 'DELETE', status })
  const theirs = () => store.users.findById(mira.id).lean()
  const act = async (method, path) => {
    const { revision } = await theirs()
    return boss(`${base}/${mira.id}${path}`, method === 'POST' ? {} : null, { method, version: revision })
  }
  return { ...test, chief: test.boss, boss, mira, phone, signIn, leave, theirs, act }
}
const fill = async (person) => {
  const { data } = await person('imports/validate', { ledger: sample() }, { version: 0 })
  await person('imports/' + data.importId + '/commit', { confirmed: true }, { status: 201, version: 0 })
}

test('somebody deletes their own account, comes back, and leaves for good', async (t) => {
  const { store, boss, mira, phone, signIn, leave, theirs, act, messages, chief } = await stage(t)
  await store.users.updateOne({ _id: mira.id }, { $set: { verified: true } })
  await fill(phone)
  const tablet = await signIn()

  await t.test('a wrong or missing password changes nothing', async () => {
    const { error } = await leave(phone, { password: 'not-the-password' }, 403)
    assert.equal(error.code, 'REAUTH')
    await leave(phone, {}, 422)
    await leave(phone, { password: mira.password, sure: true }, 422)
    assert.equal((await theirs()).removed, undefined)
    await phone('me')
  })

  await t.test('the super admin cannot, because there must always be one', async () => {
    const { error } = await leave(boss, { password: chief.password }, 403)
    assert.equal(error.code, 'SUPER_ADMIN')
    assert.equal((await store.users.findOne({ role: 'Super admin' }).lean()).removed, undefined)
    await boss('me')
  })

  await t.test(
    'every device is signed out at once, and an email says until when it can come back',
    async () => {
      const { data } = await leave(phone)
      const { removed, epoch } = await theirs()
      assert.ok(Date.now() - removed < 10000)
      assert.ok(epoch > 0)
      assert.match(data.erasedOn, /^\d{4}-\d\d-\d\d$/)
      assert.ok(Math.abs(Date.parse(data.erasedOn) - removed.getTime() - 30 * day) < 2 * day)
      assert.deepEqual(messages.at(-1), { to: mira.email, day: data.erasedOn })
      for (const client of [phone, tablet]) await client('me', null, { status: 401 })
      await leave(phone, { password: mira.password }, 401)
      await signIn(mira, 401)
      for (const name of ['sessions', 'devices', 'tokens'])
        assert.equal(await store[name].countDocuments({ user: mira.id }), 0, name)
    }
  )

  await t.test('the super admin sees it in the list and in the history', async () => {
    const { people } = (await boss(base)).data
    assert.ok(people.find(({ id }) => id === mira.id).erasedOn)
    const [last] = (await boss(`${base}/${mira.id}/history`)).data.events
    assert.deepEqual([last.action, last.by, last.name], ['left', 'Mira', 'Mira'])
    assert.equal((await boss('admin/history')).data.events[0].action, 'left')
  })

  await t.test('within 30 days everything comes back', async () => {
    await eraseAccounts(store)
    await act('POST', '/restore')
    const again = await signIn()
    const { ledger } = (await again('ledger/changes?since=')).data
    assert.equal(ledger.rows.length, sample().rows.length)
    await leave(again)
  })

  await t.test('after 30 days nothing is left', async () => {
    await store.users.updateOne({ _id: mira.id }, { $set: { removed: new Date(Date.now() - 31 * day) } })
    await boss(`${base}/${mira.id}`, null, { status: 404 })
    await eraseAccounts(store)
    assert.equal(await theirs(), null)
    assert.equal(await store.entries.countDocuments(), 0)
    // The address is free again, for a new account that begins with nothing.
    const { data } = await boss(base, { name: 'Mira', email: mira.email }, { status: 201 })
    assert.notEqual(data.person.id, mira.id)
  })
})

test('two devices at once: one closes it, and the other hears that it is over', async (t) => {
  const { store, mira, phone, signIn, leave } = await stage(t)
  const tablet = await signIn()
  const answers = await Promise.all(
    [phone, tablet].map((client) => leave(client, undefined, [200, 401, 412]))
  )
  assert.equal(answers.filter(({ data }) => data?.erasedOn).length, 1)
  assert.equal(await store.audit.countDocuments({ action: 'left', target: mira.id }), 1)
})

test('an address that nobody has confirmed gets no email', async (t) => {
  const { phone, leave, theirs, messages } = await stage(t)
  await leave(phone)
  assert.ok((await theirs()).removed)
  assert.ok(!messages.some(({ day }) => day))
})

test('an email that cannot be sent changes nothing about it', async (t) => {
  const { store, mira, phone, leave, theirs } = await stage(t, {
    goodbye: () => Promise.reject(Error('Brevo: 500')),
  })
  await store.users.updateOne({ _id: mira.id }, { $set: { verified: true } })
  t.mock.method(console, 'error', () => {})
  await leave(phone)
  assert.ok((await theirs()).removed)
  await new Promise((done) => setTimeout(done, 20))
  assert.deepEqual(console.error.mock.calls[0].arguments, ['Goodbye not sent.', 'Brevo: 500'])
})

test('whoever needs a code to sign in needs one for this as well', async (t) => {
  const { store, config, mira, phone, leave, theirs, messages } = await stage(t)
  config.needsCode = () => true
  const { password } = mira
  // Without the right password there is no code either.
  await leave(phone, { password: 'not-the-password' }, 403)
  assert.ok(!messages.some(({ leaving }) => leaving))
  const { data } = await leave(phone, { password }, 202)
  assert.deepEqual(data, { step: 'code', to: 'm•••@example.test', wait: 60 })
  const { code, where, to } = messages.at(-1)
  assert.deepEqual([to, where, messages.at(-1).leaving], [mira.email, 'a phone', true])
  assert.equal((await theirs()).removed, undefined)
  await phone('me')

  const wrong = String((Number(code) + 1) % 1000000).padStart(6, '0')
  assert.equal((await leave(phone, { password, code: wrong }, 422)).error.code, 'CODE')
  await leave(phone, { password: 'not-the-password', code }, 403)
  // Asking again too soon sends no second one, and the first still works.
  const { wait } = (await leave(phone, { password }, 202)).data
  assert.ok(wait > 0 && wait <= 60)
  assert.equal(messages.filter(({ leaving }) => leaving).length, 1)
  assert.equal((await theirs()).removed, undefined)
  await leave(phone, { password, code })
  assert.ok((await theirs()).removed)
  // Brought back, the same code opens nothing any more.
  await store.users.updateOne({ _id: mira.id }, { $unset: { removed: 1 } })
  config.needsCode = undefined
  const again = createClient(config)
  await again('auth/sessions', { email: mira.email, password }, { status: 201 })
  config.needsCode = () => true
  await leave(again, { password, code }, 422)
})

/** Collections that belong to nobody, and why nothing in them has to go. */
const shared = {
  audit: 'says who changed whose access, only with numbers instead of names, for a year',
  locks: 'one document for all changes of the super admin',
  aibudget: 'how much of the free allowance is used, by everybody together',
  emailbudget: 'when emails were sent, never to whom',
  counts: 'one document for each day with totals, and nobody is named',
}
/** How the documents of a collection say whose they are. A new collection has to be one of these, or in the list above. */
function ownerIn(name, { schema }) {
  if (name === 'users') return '_id'
  // The number of the person as text, next to a document that is for everyone.
  if (name === 'rules') return '_id as text'
  const found = ['user', 'owner', 'ledger'].filter((path) => schema.path(path))
  if (found.length) return found
  // One document for each person, under their id.
  return schema.path('_id').options.required && !schema.path('_id').options.auto ? '_id' : null
}

test('erasing an account leaves nothing in any collection, and touches nobody else', async (t) => {
  const { store, close } = await startTest()
  t.after(close)
  const people = [new Types.ObjectId(), new Types.ObjectId()]
  const ledgers = people.map(() => new Types.ObjectId())
  const places = Object.entries(models).filter(([name]) => !shared[name])
  assert.ok(places.length > 18)
  // Only whose they are matters here, so nothing checks whether they are complete.
  for (const [name] of places)
    await store.db.db.command({ collMod: store[name].collection.name, validationLevel: 'off' })
  for (const [i, id] of people.entries()) {
    const removed = i ? {} : { removed: new Date(0) }
    const user = { name: 'Test', email: i + '@example.test', role: 'Member', ...removed }
    for (const [name, model] of places) {
      const owner = ownerIn(name, model)
      assert.ok(owner, `Whose is what is in ${name}? See eraseAccount in db/cleaner.js.`)
      const whose = { user: id, owner: id, ledger: ledgers[i], _id: id }
      const document = Object.fromEntries([owner].flat().map((path) => [path, whose[path]]))
      if (name === 'rules') document._id = String(id)
      if (name === 'ledgers') Object.assign(document, { _id: ledgers[i], state: 'active' })
      if (name === 'users') Object.assign(document, user)
      await store[name].collection.insertOne({ ...document, id: 'x' + i, key: 'x' + i })
    }
  }
  const left = async (i) => {
    const whose = [people[i], ledgers[i], String(people[i])]
    const counts = await Promise.all(
      places.map(async ([name]) => {
        const about = ['_id', 'user', 'owner', 'ledger'].map((path) => ({ [path]: { $in: whose } }))
        return [name, await store[name].collection.countDocuments({ $or: about })]
      })
    )
    return counts.filter(([, count]) => count).map(([name]) => name)
  }
  assert.equal((await left(0)).length, places.length)
  await eraseAccount(store, people[1])
  assert.equal((await left(1)).length, places.length, 'an account that was not deleted is left alone')
  await eraseAccount(store, people[0])
  assert.deepEqual(await left(0), [])
  assert.equal((await left(1)).length, places.length)
})

test('the emails say what happens, and what to do if it was somebody else', async () => {
  const sent = []
  const env = { SMTP_URL: 'smtp://localhost:1025', MAIL_FROM: 'MoneyManager <app@example.test>' }
  const { goodbye, leavingCode } = createMessages(env, {
    smtp: { sendMail: async (mail) => sent.push(mail) },
  })
  await leavingCode('a@example.test', '012345', 'Chrome on Windows')
  await goodbye('a@example.test', '2027-01-30')
  const [code, last] = sent
  assert.match(code.text, /^ {4}012345$/m)
  assert.match(code.text, /deletes your account[^]*Chrome on Windows\. If that was not you/)
  assert.match(last.text, /erased for good on 30 January 2027[^]*If this was not you/)
  for (const { text } of sent) assert.doesNotMatch(text, /https?:/)
  assert.deepEqual([createMessages({}).goodbye, createMessages({}).leavingCode], [undefined, undefined])
})
