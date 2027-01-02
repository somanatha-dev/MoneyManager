// Suspended and locked accounts: who is kept out, what somebody can still do, and that nothing else is open to them.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { startTest, createClient, join } = require('../db/testStore')
const { liftAll } = require('../db/cleaner')
const { moveAll, quietDays } = require('./moving')
const { clock, shift } = require('../../../Frontend/src/domain/model.js')
const { sample } = require('../../../Frontend/tests/fixtures/ledger.js')

const password = 'Test-' + randomUUID()
const mira = 'mira@example.test'
const day = 86400000
const today = '2026-12-27'
const evening = Date.parse('2026-12-27T16:00:00Z')

/** A server that sends codes by email, its super admin, and Mira with some records. */
async function stage(t, options = {}) {
  const messages = []
  const codes = { by: 'email', send: async (to, code) => messages.push({ to, code }) }
  const more = { codesPerAddress: 1000, changesBySuper: 1000, questionsPerMinute: 1000 }
  const test = await startTest({ codes, ...more, ...options })
  t.after(test.close)
  const { config, store } = test
  config.now = () => evening
  config.signInCode = async (to, code) => messages.push({ to, code })
  config.goodbye = async (to, day) => messages.push({ to, day })
  const client = () => createClient(config, { app: 'android 2.0.1 (4)' })
  const device = { name: 'Pixel' }
  const signIn = async (who, status = 201, secret = password) =>
    who('auth/sessions', { email: mira, password: secret, device }, { status })
  const boss = client()
  await boss('auth/sessions', { email: test.boss.email, password: test.boss.password }, { status: 201 })
  const Mira = client()
  const { id } = await join(boss, Mira, { name: 'Mira Rao', email: mira, password })
  await store.users.updateOne({ _id: id }, { $set: { verified: true } })
  const { data } = await Mira('imports/validate', { ledger: sample() }, { version: 0 })
  await Mira('imports/' + data.importId + '/commit', { confirmed: true }, { status: 201 })
  const read = async () => (await boss('admin/people/' + id)).data
  const stop = async (body, status = 200) => {
    const version = (await read()).revision
    const answer = await boss(`admin/people/${id}/stopped`, body, { method: 'PUT', version, status })
    return answer.data?.person ?? answer.error
  }
  /** What a suspended person gets for the right password. */
  const paused = async () => (await signIn(client(), 403)).error.stopped
  const still = (path, body, status) => client()('auth/stopped/' + path, body, { status })
  const actions = async (who = boss) => {
    const path = who === boss ? `admin/people/${id}/history` : 'me/history'
    return (await who(path)).data.events.map(({ action, detail }) =>
      [action, detail].filter(Boolean).join(': ')
    )
  }
  const forgot = async () => {
    await store.codes.deleteMany({})
    const count = messages.length
    await client()('auth/recovery', { email: mira }, { status: 202 })
    for (let i = 0; i < 200 && messages.length === count; i++)
      await new Promise((done) => setTimeout(done, 25))
    return messages.at(-1).code
  }
  return { ...test, messages, client, signIn, boss, Mira, id, read, stop, paused, still, actions, forgot }
}
const until = '2027-01-03'
const reason = 'Please talk to me first.'

test('a suspended account', async (t) => {
  const { store, config, client, signIn, boss, Mira, id, read, stop, paused, still, actions } = await stage(t)

  await t.test('every device is signed out, and the password says why', async () => {
    const tablet = client()
    await signIn(tablet)
    const person = await stop({ kind: 'suspended', until, words: '  ' + reason + ' ' })
    assert.equal(person.on, false)
    const { kind, until: end, words } = person.stopped
    assert.deepEqual([kind, end, words], ['suspended', until, reason])
    for (const device of [Mira, tablet]) await device('bootstrap', null, { status: 401 })
    const { error } = await signIn(client(), 403)
    assert.equal(error.code, 'SUSPENDED')
    // An app from before this shows just these words.
    assert.equal(error.message, 'This account is suspended until Sunday 3 January. ' + reason)
    const { ticket, ...rest } = error.stopped
    assert.equal(ticket.length, 43)
    assert.deepEqual(rest, { name: 'Mira Rao', until, words: reason, entries: true })
    // A wrong password says nothing about it.
    assert.equal((await signIn(client(), 401, 'something else')).error.code, 'SIGN_IN')
  })

  await t.test('their records are still theirs', async () => {
    const { ticket } = await paused()
    const { data } = await still('backup', { ticket })
    assert.deepEqual([data.app, data.saved], ['MoneyManager', today])
    assert.equal(data.ledger.rows.length, sample().rows.length)
  })

  await t.test('the ticket opens nothing else, and no other ticket opens this', async () => {
    const { ticket } = await paused()
    const thief = client()
    await thief('auth/sessions/code', { ticket, code: '123456' }, { status: 422 })
    await thief('auth/recovery/complete', { token: ticket, password }, { status: 422 })
    await thief('auth/email/confirm', { token: ticket }, { status: 422 })
    for (const bad of ['x'.repeat(43), ticket.slice(0, 42)]) await still('backup', { ticket: bad }, 422)
    await store.tokens.updateMany({ purpose: 'stopped' }, { $set: { expires: new Date(Date.now() - 1) } })
    assert.equal((await still('backup', { ticket }, 422)).error.code, 'TICKET')
  })

  await t.test('they can write once, and the super admin reads it', async () => {
    const { ticket } = await paused()
    const text = 'It was my brother. It will not happen again.'
    await still('review', { ticket, text: ' ' }, 422)
    await still('review', { ticket, text })
    assert.equal((await still('review', { ticket, text }, 409)).error.code, 'ASKED')
    assert.equal((await read()).stopped.review.text, text)
    assert.equal((await paused()).review, text)
    assert.equal((await actions())[0], 'review')
    // Another reason or another day does not take it away, and is no second chance to write.
    const person = await stop({ kind: 'suspended', words: 'I read it. Until Sunday.', until })
    assert.equal(person.stopped.review.text, text)
  })

  await t.test('lifting it lets them in, and says so to them', async () => {
    const { ticket } = await paused()
    assert.equal((await stop({ kind: null })).stopped, undefined)
    for (const path of ['backup', 'review', 'leave'])
      assert.equal((await still(path, { ticket, text: 'x', password }, 422)).error.code !== undefined, true)
    await signIn(Mira)
    assert.equal(Mira.db.rows.length, sample().rows.length)
    assert.deepEqual(await actions(Mira), [
      'lift',
      'suspend: Until 3 January. “I read it. Until Sunday.”',
      `suspend: Until 3 January. “${reason}”`,
      'create',
    ])
  })

  await t.test('it ends by itself on its day, before the clean-up as well as after it', async () => {
    await stop({ kind: 'suspended', until: '2026-12-28' })
    await signIn(client(), 403)
    config.now = () => evening + day
    await signIn(client())
    assert.equal((await read()).stopped, undefined)
    config.now = () => evening
    await signIn(client(), 403)
    await liftAll(store, today)
    await signIn(client(), 403)
    await liftAll(store, '2026-12-28')
    await signIn(client())
    assert.equal((await store.users.findById(id).lean()).stopped, undefined)
  })

  await t.test('what cannot be', async () => {
    for (const body of [
      { kind: 'suspended', until: today },
      { kind: 'suspended', until: shift(today, 400) },
      { kind: 'suspended', words: 'x'.repeat(301) },
      { kind: 'locked', until },
      { kind: 'gone' },
      {},
    ])
      assert.equal((await stop(body, 422)).code, 'INVALID', JSON.stringify(body))
    await store.sessions.updateMany({}, { $set: { created: new Date(Date.now() - 3600000) } })
    assert.equal((await stop({ kind: 'locked' }, 403)).code, 'REAUTH', 'only after the password')
    assert.equal((await read()).stopped, undefined)
    await signIn(client())
  })
})

test('deleting a suspended account', async (t) => {
  const { store, config, signIn, client, messages, stop, paused, still, read, actions } = await stage(t, {
    needsCode: undefined,
  })
  await stop({ kind: 'suspended' })
  const { ticket, entries } = await paused()
  assert.equal(entries, true)
  assert.equal((await still('leave', { ticket, password: 'wrong one' }, 403)).error.code, 'REAUTH')
  const { data } = await still('leave', { ticket, password })
  assert.match(data.erasedOn, /^\d{4}-\d\d-\d\d$/)
  assert.deepEqual(messages.at(-1), { to: mira, day: data.erasedOn })
  await signIn(client(), 401)
  await still('backup', { ticket }, 422)
  assert.equal((await actions())[0], 'left')
  // Restoring brings back the account as it was, which is suspended.
  assert.equal((await read()).erasedOn, data.erasedOn)
  assert.equal((await store.users.findOne({ email: mira }).lean()).stopped.kind, 'suspended')
  assert.equal(config.needsCode, undefined)
})

test('whoever needs a code types it first', async (t) => {
  const { config, client, signIn, messages, stop, still } = await stage(t)
  await stop({ kind: 'suspended', words: reason })
  config.needsCode = () => true
  const phone = client()
  const { data } = await signIn(phone, 202)
  // Until then it looks like any other account.
  assert.deepEqual(Object.keys(data).sort(), ['spare', 'step', 'ticket', 'to', 'wait'])
  const { code } = messages.at(-1)
  const { error } = await phone('auth/sessions/code', { ticket: data.ticket, code }, { status: 403 })
  assert.equal(error.code, 'SUSPENDED')
  // Nobody is signed in, and this device is not trusted either.
  await phone('bootstrap', null, { status: 401 })
  await signIn(phone, 202)
  const { ticket } = error.stopped
  assert.ok((await still('backup', { ticket })).data.ledger)
  // They have just typed a code, so leaving needs only the password.
  assert.ok((await still('leave', { ticket, password })).data.erasedOn)
})

test('a locked account', async (t) => {
  const { store, config, client, signIn, Mira, id, read, stop, still, actions, forgot } = await stage(t)
  const thief = client()
  await signIn(thief)

  await t.test('nobody gets anything out of it, with or without the password', async () => {
    const person = await stop({ kind: 'locked' })
    assert.deepEqual([person.on, person.stopped.kind], [false, 'locked'])
    for (const device of [Mira, thief]) await device('bootstrap', null, { status: 401 })
    const { error } = await signIn(thief, 403)
    assert.equal(error.code, 'LOCKED')
    assert.match(error.message, /Forgot your password\?/)
    assert.equal(error.stopped, undefined)
    assert.equal(await store.tokens.countDocuments({ purpose: 'stopped' }), 0)
    // It says so before a code goes out. The thief may have the inbox as well.
    config.needsCode = () => true
    assert.equal((await signIn(thief, 403)).error.code, 'LOCKED')
    config.needsCode = undefined
  })

  await t.test('a code and a new password open it for the owner, and only for them', async () => {
    const next = 'New-' + randomUUID()
    const code = await forgot()
    const { token } = (await client()('auth/recovery/check', { email: mira, code })).data
    await client()('auth/recovery/complete', { token, password: next })
    await signIn(thief, 401)
    await signIn(Mira, 201, next)
    assert.equal((await read()).stopped, undefined)
    assert.deepEqual((await actions()).slice(0, 3), ['unlock-own', 'lock', 'create'])
    await store.users.updateOne({ _id: id }, { $set: { verified: false } })
  })

  await t.test('without a confirmed address only the super admin can unlock it', async () => {
    await stop({ kind: 'locked' })
    const own = (await store.users.findById(id).select('+password').lean()).password
    await store.users.updateOne({ _id: id }, { $set: { verified: true } })
    const next = 'Again-' + randomUUID()
    const { token } = (await client()('auth/recovery/check', { email: mira, code: await forgot() })).data
    await client()('auth/recovery/complete', { token, password: next })
    assert.notEqual(own, (await store.users.findById(id).select('+password').lean()).password)
    await store.users.updateOne({ _id: id }, { $set: { verified: false } })
    await stop({ kind: 'locked' })
    const { error } = await signIn(client(), 403, next)
    assert.match(error.message, /Ask the person who runs MoneyManager/)
    await stop({ kind: null })
    await signIn(Mira, 201, next)
    assert.equal((await actions())[0], 'unlock')
  })

  await t.test('a new password does not end a suspension', async () => {
    await store.users.updateOne({ _id: id }, { $set: { verified: true } })
    await stop({ kind: 'suspended' })
    const { token } = (await client()('auth/recovery/check', { email: mira, code: await forgot() })).data
    await client()('auth/recovery/complete', { token, password })
    assert.equal((await signIn(client(), 403)).error.code, 'SUSPENDED')
    await still('backup', { ticket: (await signIn(client(), 403)).error.stopped.ticket })
  })
})

test('somebody who cannot sign in loses nothing else', async (t) => {
  const { store, boss, client, signIn, id, read, stop, paused } = await stage(t)

  await t.test('a new address waits until they can say no', async () => {
    const { revision } = await read()
    await boss(
      `admin/people/${id}/address`,
      { email: 'x@example.test' },
      { method: 'PUT', version: revision }
    )
    await stop({ kind: 'suspended' })
    await moveAll(store, Date.now() + (quietDays + 2) * day)
    assert.equal((await read()).email, mira)
    await stop({ kind: null })
    // The days start again when they are back.
    const { moving } = await store.users.findById(id).lean()
    assert.ok(Date.now() - moving.since < 60000)
  })

  await t.test('an account that was switched off before there were suspended ones', async () => {
    await store.users.updateOne({ _id: id }, { $set: { on: false }, $unset: { stopped: 1 } })
    await liftAll(store, today)
    const person = await read()
    assert.deepEqual([person.on, person.stopped.kind, person.stopped.until], [false, 'suspended', undefined])
    assert.ok((await paused()).entries)
    const { revision } = person
    await liftAll(store, today)
    assert.equal((await read()).revision, revision, 'only once')
    // The switch of an older app opens it again.
    await boss(`admin/people/${id}/access`, { on: true }, { method: 'PUT', version: revision })
    await signIn(client())
  })
  await t.test('an account that never had records says so', async () => {
    await store.ledgers.deleteMany({ owner: id })
    await stop({ kind: 'suspended' })
    const { ticket, entries } = await paused()
    assert.equal(entries, false)
    await client()('auth/stopped/backup', { ticket }, { status: 404 })
  })
  assert.equal(clock(evening).slice(0, 10), today)
})
