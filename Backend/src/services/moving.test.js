// Nobody but the owner gets into an account that is in use. The super admin can neither choose a password for
// it nor lead its codes to another inbox, and can only ask for a new address.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { startTest, createClient, join } = require('../db/testStore')
const { requests } = require('../routes/contract')
const { createMessages } = require('./messages')
const { moveAll, quietDays } = require('./moving')

const minute = 60000
const day = 1440 * minute
const wait = quietDays * day
const password = 'Test-' + randomUUID()
const mira = 'mira@example.test'
const next = 'mira.new@example.test'
const secret = 'Doctor, nobody may know'

/** A server that sends codes by email, its super admin, Anil, and Mira with an entry that is nobody's business. */
async function stage(t, options = {}) {
  const messages = []
  const codes = { by: 'email', send: async (to, code) => messages.push({ to, code }) }
  const test = await startTest({ codes, codesPerAddress: 10000, changesBySuper: 10000, ...options })
  t.after(test.close)
  const { config, store } = test
  config.addressNotice = async (to, moving) => messages.push({ to, moving })
  config.requestsPerMinute = 100000
  const client = (app = 'android 2.0.1 (4)') => createClient(config, { app })
  const signIn = (who, email, secret = password, status = 201) =>
    who('auth/sessions', { email, password: secret }, { status })
  const [boss, Anil, Mira] = [client(), client(), client()]
  await signIn(boss, test.boss.email, test.boss.password)
  await join(boss, Anil, { name: 'Anil', email: 'anil@example.test', password })
  const { id } = await join(boss, Mira, { name: 'Mira', email: mira, password })
  await store.users.updateOne({ _id: id }, { $set: { verified: true } })
  await Mira('ledger', {}, { status: 201, version: 0 })
  const [{ id: cat }] = Mira.db.cats
  await Mira('entries', {
    ...{ id: randomUUID(), type: 'expense', cat, level: 0, fixed: false },
    ...{ amount: 95000, date: '2026-12-27', time: '10:00', note: secret },
  })
  const stored = () => store.users.findById(id).select('+password').lean()
  /** What somebody does with Mira's account. */
  const act = async (who, method, path, body, status = 200) => {
    const version = (await stored())?.revision ?? 1
    const answer = await who(`admin/people/${id}${path}`, body, { method, version, status })
    return answer.data ?? answer.error
  }
  /** As if so much time had passed since the super admin asked. */
  const earlier = async (time) =>
    store.users.updateOne({ _id: id }, { $set: { 'moving.since': new Date(Date.now() - time) } })
  const ask = (email = next, who = boss) => act(who, 'PUT', '/address', { email })
  /** Asks for a code like somebody who forgot their password. Gives the code if one goes to that inbox. */
  const forgot = async (email, expected) => {
    await store.codes.deleteMany({})
    const count = messages.length
    await client()('auth/recovery', { email }, { status: 202 })
    for (let i = 0; i < (expected ? 400 : 12) && messages.length === count; i++)
      await new Promise((done) => setTimeout(done, 25))
    const last = messages.length > count ? messages.at(-1) : {}
    return last.to === email ? last.code : undefined
  }
  const choose = async (email, code, password) => {
    const { token } = (await client()('auth/recovery/check', { email, code })).data
    await client()('auth/recovery/complete', { token, password })
  }
  return {
    ...test,
    messages,
    client,
    signIn,
    boss,
    Anil,
    Mira,
    id,
    stored,
    act,
    earlier,
    ask,
    forgot,
    choose,
  }
}

test('whatever the super admin tries, and in whatever order, nobody else gets in', async (t) => {
  const { store, config, boss, id, stored, act, forgot, client, signIn } = await stage(t)
  const evil = 'evil@example.test'
  const known = 'known-to-the-boss'
  /** What can be said in each request about one person. */
  const tries = {
    'patch /admin/people/:id': [{ email: evil }, { phone: '9876500000' }, { name: 'Mira', email: evil }],
    'put /admin/people/:id/password': [{}, { password: known }],
    'put /admin/people/:id/address': [{ email: evil }, { email: mira }],
    'delete /admin/people/:id/address': [null],
    'put /admin/people/:id/access': [{ on: false }, { on: true }],
    'put /admin/people/:id/stopped': [
      { kind: 'suspended', until: '2026-12-28', words: evil },
      { kind: 'locked' },
      { kind: null },
    ],
    'patch /admin/people/:id/rules': [{ switch: 'ai', on: false }],
    'delete /admin/people/:id/sessions': [null],
    'delete /admin/people/:id': [null],
    'post /admin/people/:id/restore': [{}],
    'post /admin/people/:id/erase': [{}],
  }
  const all = requests.filter(({ method, path }) => method !== 'get' && path.startsWith('/admin/people/'))
  // Whoever adds one has to add it here as well.
  assert.deepEqual(all.map(({ name }) => name).sort(), Object.keys(tries).sort())
  const moves = Object.entries(tries).flatMap(([name, bodies]) => {
    const [method, path] = name.split(' ')
    return bodies.map((body) => [method.toUpperCase(), path.replace('/admin/people/:id', ''), body])
  })
  const before = await stored()
  const passwords = [known]

  /** Every step may be refused. What counts is how the account looks afterwards. */
  async function go(steps) {
    await store.users.deleteOne({ _id: id })
    await store.users.collection.insertOne(before)
    for (const [method, path, body] of steps) {
      const { password: given } = await act(boss, method, path, body, [200, 404, 409, 412])
      if (given) passwords.push(given)
    }
    // The clean-up runs, and nobody has had the time to answer yet.
    await moveAll(store, Date.now() + 60 * minute)
    const now = await stored()
    if (!now) return
    const words = steps.map((step) => JSON.stringify(step)).join(' then ')
    assert.deepEqual([now.password, now.email], [before.password, mira], words)
  }

  await t.test('one after the other, with a real try to get in', async () => {
    for (const move of moves) {
      await go([move])
      assert.equal(await forgot(evil, false), undefined)
      for (const email of JSON.stringify(move).includes(evil) ? [mira, evil] : [mira])
        await signIn(client(), email, known, 401)
    }
    assert.deepEqual(passwords, [known], 'no new password was given')
  })
  await t.test('any two of them', async () => {
    for (const one of moves) for (const two of moves) await go([one, two])
  })
  await t.test('and many in a row', async () => {
    let seed = 7
    const pick = () => moves[(seed = (seed * 48271) % 2147483647) % moves.length]
    for (let i = 0; i < 120; i++) await go(Array.from({ length: 6 }, pick))
  })
  await t.test('also on a server that sends text messages', async () => {
    const { codes } = config
    config.codes = { ...codes, by: 'mobile' }
    await go([['PATCH', '', { phone: '9876500000' }]])
    assert.equal((await stored()).phone, before.phone)
    config.codes = codes
  })
})

test('a new address waits for its owner', async (t) => {
  const { store, messages, boss, Anil, Mira, client, signIn, stored, act, ask, earlier, forgot, choose } =
    await stage(t)
  const listed = async () => (await boss('admin/people')).data.people.find(({ name }) => name === 'Mira')
  const mine = async () => (await Mira('me')).data
  const answer = (email, agree, status) => Mira('me/address', { email, agree }, { method: 'PUT', status })
  const actions = async () => (await Mira('me/history')).data.events.map(({ action }) => action)

  await t.test('both see it, and nothing has changed yet', async () => {
    assert.equal((await act(Anil, 'PUT', '/address', { email: next }, 403)).code, 'ADMIN_ONLY')
    const { person } = await ask()
    assert.deepEqual([person.email, person.moving.email], [mira, next])
    assert.deepEqual((await listed()).moving, person.moving)
    assert.deepEqual((await mine()).moving, person.moving)
    assert.deepEqual((await Mira('bootstrap')).data.me.moving, person.moving)
    // An email goes to the inbox that is known to be hers.
    assert.deepEqual(messages.at(-1), { to: mira, moving: person.moving })
    await signIn(client(), next, password, 401)
    await signIn(client(), mira)
    assert.equal(await forgot(next, false), undefined)
    assert.match(await forgot(mira, true), /^\d{6}$/)
  })
  await t.test('she says no', async () => {
    assert.equal((await answer('else@example.test', true, 409)).error.code, 'ANSWERED')
    const { data } = await answer(next, false)
    assert.deepEqual([data.email, data.moving], [mira, undefined])
    assert.equal((await answer(next, true, 409)).error.code, 'ANSWERED', 'too late for a yes')
    const { events } = await act(boss, 'GET', '/history')
    assert.deepEqual(
      events.slice(0, 2).map(({ action, by }) => [action, by]),
      [
        ['address-no', 'Mira'],
        ['address', ''],
      ]
    )
    // Her own list has what others did.
    assert.deepEqual(await actions(), ['address', 'create'])
  })
  await t.test('the super admin takes it back', async () => {
    assert.equal((await act(boss, 'DELETE', '/address', null, 409)).code, 'INVALID')
    await ask()
    assert.equal((await act(boss, 'DELETE', '/address')).person.moving, undefined)
    assert.equal((await mine()).moving, undefined)
  })
  await t.test('a new password with a code from the old inbox stops it', async () => {
    await ask()
    await choose(mira, await forgot(mira, true), password)
    assert.equal((await stored()).moving, undefined)
    await signIn(Mira, mira)
  })
  await t.test('she says yes, and stays signed in', async () => {
    await act(boss, 'PATCH', '', { name: 'Mira', email: next })
    const { data } = await answer(next, true)
    assert.deepEqual([data.email, data.verified, data.moving], [next, true, undefined])
    await Mira('bootstrap')
    await signIn(client(), mira, password, 401)
    await signIn(client(), next)
    assert.match(await forgot(next, true), /^\d{6}$/)
    assert.ok((await Mira('bootstrap')).data.ledger.rows.some(({ note }) => note === secret))
  })
  await t.test('an address that nobody has confirmed can be allowed for codes', async () => {
    assert.equal((await act(boss, 'PUT', '/address', { email: next }, 409)).code, 'INVALID')
    await store.users.updateOne({ email: next }, { $set: { verified: false } })
    const count = messages.length
    await ask(next)
    // It could be the inbox of a stranger, so nothing goes there.
    assert.equal(messages.length, count)
    assert.equal((await answer(next, true)).data.verified, true)
  })
  await t.test('somebody else has it already, or took it in the meantime', async () => {
    assert.equal(
      (await act(boss, 'PUT', '/address', { email: 'anil@example.test' }, 409)).code,
      'EMAIL_TAKEN'
    )
    await ask(mira)
    await boss('admin/people', { name: 'New', email: mira }, { status: 201 })
    assert.equal((await answer(mira, true, 409)).error.code, 'EMAIL_TAKEN')
    await earlier(wait + minute)
    await moveAll(store)
    const { email, moving } = await stored()
    assert.deepEqual([email, moving], [next, undefined])
    assert.equal((await actions())[0], 'address-back')
  })
})

test('without an answer it only counts when nobody uses the account', async (t) => {
  const { store, boss, client, signIn, id, stored, act, ask, earlier, forgot, choose } = await stage(t)
  const email = async () => (await stored()).email
  const since = async () => Date.now() - (await stored()).moving.since
  /** As if all phones had been in a drawer for a while. */
  const idle = () =>
    store.sessions.updateMany({ user: id }, { $set: { seen: new Date(Date.now() - 5 * day) } })

  await t.test('using it starts the days again, on every version of the app', async () => {
    // Version 1 does not say which one it is, and shows no question.
    for (const app of [undefined, 'android 2.0.1 (4)']) {
      const phone = client(app)
      await signIn(phone, mira)
      await ask()
      await earlier(wait - minute)
      await idle()
      await phone('bootstrap')
      assert.ok((await since()) < minute, app)
      await moveAll(store, Date.now() + wait - minute)
      assert.equal(await email(), mira)
      await act(boss, 'DELETE', '/address')
    }
  })
  await t.test('so does signing in', async () => {
    await ask()
    await earlier(wait - minute)
    await signIn(client(), mira)
    assert.ok((await since()) < minute)
  })
  await t.test('nobody can be kept out until the days are over', async () => {
    await earlier(wait - minute)
    await act(boss, 'PUT', '/access', { on: false })
    await earlier(10 * day)
    await moveAll(store)
    assert.equal(await email(), mira, 'not while sign-in is off')
    await act(boss, 'PUT', '/access', { on: true })
    await moveAll(store)
    assert.equal(await email(), mira, 'and not right after that')
    await earlier(wait - minute)
    await act(boss, 'DELETE', '/sessions')
    assert.ok((await since()) < minute)
    await act(boss, 'DELETE', '')
    await earlier(10 * day)
    await moveAll(store)
    await act(boss, 'POST', '/restore', {})
    await moveAll(store)
    assert.equal(await email(), mira)
  })
  await t.test('after seven quiet days somebody who lost phone, inbox and password is back', async () => {
    await earlier(wait - minute)
    await moveAll(store)
    assert.equal(await email(), mira)
    await earlier(wait + minute)
    await moveAll(store)
    const { verified, moving, revision } = await stored()
    assert.deepEqual([await email(), verified, moving], [next, true, undefined])
    await moveAll(store)
    assert.equal((await stored()).revision, revision, 'once')
    const mine = 'Mine-again-' + randomUUID()
    await choose(next, await forgot(next, true), mine)
    const phone = client()
    await signIn(phone, next, mine)
    assert.ok((await phone('bootstrap')).data.ledger.rows.some(({ note }) => note === secret))
    assert.equal((await phone('me/history')).data.events[0].action, 'email')
  })
})

test('an account that nobody has used yet gets another address at once', async (t) => {
  const { boss, client, signIn } = await stage(t)
  const { person, password: given } = (
    await boss('admin/people', { name: 'Tara', email: 'tarra@example.test' }, { status: 201 })
  ).data
  const change = async (method, path, body) => {
    const version = (await boss('admin/people/' + person.id)).data.revision
    return (await boss(`admin/people/${person.id}${path}`, body, { method, version })).data.person
  }
  assert.equal((await change('PATCH', '', { email: 'tara@example.test' })).email, 'tara@example.test')
  const now = await change('PUT', '/address', { email: 'tara2@example.test' })
  assert.deepEqual([now.email, now.verified, now.moving], ['tara2@example.test', false, undefined])
  const Tara = client()
  await signIn(Tara, 'tara2@example.test', given)
  assert.equal((await Tara('me/history', null, { status: 403 })).error.code, 'NEW_PASSWORD')
})

test('the email about it says enough, and not too much', async () => {
  const mails = []
  const smtp = { sendMail: async (mail) => mails.push(mail) }
  const env = { SMTP_URL: 'smtp://x', MAIL_FROM: 'a@example.test' }
  const { addressNotice } = createMessages(env, { smtp })
  await addressNotice(mira, { email: next, from: '2027-01-03T21:54' })
  const [{ to, subject, text }] = mails
  assert.deepEqual([to, subject], [mira, 'A new address for your MoneyManager account'])
  assert.match(text, /m•••@example\.test/)
  assert.match(text, /until 3 January 2027/)
  assert.ok(!text.includes(next))
  // A link next to a warning is what somebody who wants to get in would send.
  assert.doesNotMatch(text, /https?:/)
  assert.equal(createMessages({}).addressNotice, undefined)
})
