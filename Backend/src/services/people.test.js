// Who may do what with whose account, checked against the real server and not only against the rules.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { startTest, createClient, join } = require('../db/testStore')
const { eraseAccounts } = require('../db/cleaner')
const { forgetAdmins, makeSuperAdmin } = require('./identity')
const { createMessages } = require('./messages')
const { sample } = require('../../../Frontend/tests/fixtures/ledger.js')

const password = 'Test-' + randomUUID()
const at = (name) => name.toLowerCase() + '@example.test'
const base = 'admin/people'

/** Every request about one person who uses their account, with what it says. */
const requests = [
  ['PATCH', '', { name: 'New Name', phone: '98765 43210' }],
  ['PATCH', '', { email: 'moved@example.test' }],
  ['PUT', '/access', { on: false }],
  ['PUT', '/access', { on: true }],
  ['PUT', '/stopped', { kind: 'suspended' }],
  ['PUT', '/stopped', { kind: 'locked' }],
  ['PUT', '/stopped', { kind: null }],
  ['PATCH', '/rules', { switch: 'ai', on: false }],
  ['DELETE', '/sessions', null],
  ['PUT', '/address', { email: 'other@example.test' }],
  ['DELETE', '/address', null],
  ['DELETE', '', null],
  ['POST', '/restore', {}],
  ['POST', '/erase', {}],
]

async function team(t, options) {
  const stage = await startTest(options)
  t.after(stage.close)
  const { config } = stage
  const client = () => createClient(config)
  const boss = client()
  await boss('auth/sessions', { email: stage.boss.email, password: stage.boss.password }, { status: 201 })
  const people = { boss }
  const ids = {}
  for (const name of ['Anil', 'Mira', 'Noor']) {
    people[name] = client()
    ids[name] = (await join(boss, people[name], { name, email: at(name), password })).id
  }
  const read = async (name) => (await boss(`${base}/${ids[name]}`)).data
  /** Does something with a person, and says how it went. */
  async function act(who, name, method, path, body, options = {}) {
    const { version = (await read(name)).revision, status } = options
    const answer = await people[who](`${base}/${ids[name] ?? name}${path}`, body, { method, version, status })
    return answer.data ?? answer.error
  }
  const signIn = (person, name, secret = password, status = 201) =>
    person('auth/sessions', { email: at(name), password: secret }, { status })
  ids.boss = String((await stage.store.users.findOne({ role: 'Super admin' }).lean())._id)
  return { ...stage, client, people, ids, read, act, signIn }
}

/** Like the real server, which sends emails. */
const codes = { by: 'email', send: async () => {} }

test('roles', async (t) => {
  const stage = await team(t, { codes })
  const { store, people, ids, read, act, signIn, client } = stage
  const { boss, Mira } = people
  const names = async (person) => (await person(base)).data.people.map((x) => x.name).sort()

  await t.test('only the super admin sees other accounts', async () => {
    assert.deepEqual(await names(boss), ['Anil', 'Mira', 'Noor', 'Test owner'])
    for (const path of [base, `${base}/${ids.Anil}`, `${base}/${ids.Anil}/history`, 'admin/history'])
      assert.equal((await Mira(path, null, { status: 403 })).error.code, 'ADMIN_ONLY')
  })

  await t.test('nobody else can do anything to anyone, and nobody anything to the super admin', async () => {
    const before = await store.users.find().sort({ _id: 1 }).lean()
    for (const [method, path, body] of requests) {
      for (const name of ['Anil', 'Mira', 'boss'])
        await act('Mira', name, method, path, body, { version: 1, status: 403 })
      await act('boss', 'boss', method, path, body, { version: 1, status: [403, 404] })
    }
    assert.deepEqual(await store.users.find().sort({ _id: 1 }).lean(), before)
  })

  await t.test('what the super admin can do with an account that is in use', async () => {
    await act('boss', 'Noor', 'PATCH', '', { name: 'New Name', phone: '98765 43210' })
    for (const on of [false, true]) await act('boss', 'Noor', 'PUT', '/access', { on })
    await act('boss', 'Noor', 'DELETE', '/sessions')
    // Never this, once somebody uses it.
    assert.equal((await act('boss', 'Noor', 'PUT', '/password', {}, { status: 409 })).code, 'IN_USE')
    const { name, phone, on, temporary } = await read('Noor')
    assert.deepEqual(
      { name, phone, on, temporary },
      { name: 'New Name', phone: '9876543210', on: true, temporary: false }
    )
  })

  await t.test('nobody can be made an admin, because there are none', async () => {
    const add = (who, role, status) =>
      people[who](base, { name: 'X', email: randomUUID() + '@example.test', role }, { status })
    await add('boss', 'Super admin', 422)
    await add('boss', 'Admin', 422)
    await add('boss', 'Member', 201)
    await add('Mira', 'Member', 403)
    for (const role of ['Admin', 'Super admin', 'Member'])
      await act('boss', 'Mira', 'PUT', '/role', { role }, { status: 404 })
    assert.equal((await read('Mira')).role, 'Member')
    const again = await boss(base, { name: 'X', email: at('MIRA') }, { status: 409 })
    assert.equal(again.error.code, 'EMAIL_TAKEN')
  })

  await t.test(
    'whoever was an admin in version 2 has an ordinary account, and nothing tells of it',
    async () => {
      await people.Anil('ledger', {}, { status: 201, version: 0 })
      const { _id } = await store.users.findById(ids.Anil).lean()
      // As an old backup would bring it back. The database itself no longer takes it.
      const before = { $set: { role: 'Admin' } }
      await assert.rejects(store.users.collection.updateOne({ _id }, before), { code: 121 })
      await store.users.collection.updateOne({ _id }, before, { bypassDocumentValidation: true })
      await store.audit.create({ actor: ids.boss, target: _id, action: 'promote', at: new Date() })
      // Also before the clean-up has seen it.
      for (const path of [base, 'admin/history', 'admin/reports'])
        await people.Anil(path, null, { status: 403 })
      const { revision } = await store.users.findById(ids.Anil).lean()
      await forgetAdmins(store)
      await forgetAdmins(store)
      const now = await store.users.findById(ids.Anil).lean()
      assert.deepEqual([now.role, now.revision], ['Member', revision + 1])
      assert.ok((await people.Anil('bootstrap')).data.ledger)
      const { events } = (await people.Anil('me/history')).data
      assert.deepEqual(
        events.map(({ action }) => action),
        ['create']
      )
    }
  )

  await t.test('two changes at once: one wins, and the other is told', async () => {
    const { revision } = await read('Mira')
    const tablet = client()
    await tablet('auth/sessions', { email: stage.boss.email, password: stage.boss.password }, { status: 201 })
    people.tablet = tablet
    const change = (who, body) =>
      act(who, 'Mira', 'PATCH', '', body, { version: revision, status: [200, 412] })
    const [one, two] = await Promise.all([change('boss', { name: 'A' }), change('tablet', { name: 'B' })])
    assert.equal([one, two].filter((x) => x.code === 'STALE').length, 1)
    await act('boss', 'Mira', 'PATCH', '', { name: 'Mira' })
  })

  await t.test('whoever stops being the super admin in the middle of it changes nothing', async () => {
    const { transaction } = store
    const role = (role) => store.users.updateOne({ _id: ids.boss }, { $set: { role } })
    // The door has let them in already.
    store.transaction = async (work) => {
      store.transaction = transaction
      await role('Member')
      return transaction(work)
    }
    const error = await act('boss', 'Mira', 'PUT', '/access', { on: false }, { status: 403 })
    assert.equal(error.code, 'ADMIN_ONLY')
    await role('Super admin')
    assert.equal((await read('Mira')).on, true)
  })

  await t.test('a password that was typed long ago is not enough', async () => {
    const [session] = await store.sessions.find({ user: ids.boss }).lean()
    const created = new Date(Date.now() - 16 * 60000)
    await store.sessions.updateOne({ _id: session._id }, { $set: { created } })
    const error = await act('boss', 'Mira', 'PUT', '/access', { on: false }, { status: 403 })
    assert.equal(error.code, 'REAUTH')
    await boss('me', { phone: '9000000009' }, { method: 'PATCH', status: 403 })
    await store.sessions.updateOne({ _id: session._id }, { $set: { created: session.created } })
  })

  await t.test('only the server itself makes a super admin, and there is never a second one', async () => {
    await assert.rejects(store.users.updateOne({ _id: ids.Anil }, { $set: { role: 'Super admin' } }), {
      code: 11000,
    })
    const next = { email: at('Noor'), name: 'Noor', phone: '9000000003', password }
    const { isNew } = await makeSuperAdmin(store, next)
    assert.equal(isNew, false)
    const roles = Object.fromEntries((await store.users.find().lean()).map((u) => [u.email, u.role]))
    assert.deepEqual(
      Object.keys(roles).filter((email) => roles[email] !== 'Member'),
      [at('Noor')]
    )
    // Their own sign-in goes on, with nobody to look after.
    await boss(base, null, { status: 403 })
    assert.equal((await boss('me')).data.role, 'Member')
    const noor = client()
    await signIn(noor, 'Noor')
    assert.ok((await names(noor)).includes('Test boss'))
    // The same command brings back an account that is locked out.
    await makeSuperAdmin(store, { ...next, password: 'Another-' + password })
    await noor('auth/session', null, { status: 401 })
    await signIn(noor, 'Noor', 'Another-' + password)
  })
})

test('the accounts themselves', async (t) => {
  const { store, config, messages, people, ids, read, act, signIn, client } = await team(t, {
    codesPerAddress: 100,
  })
  const { boss, Mira, Noor } = people

  await t.test('a password from the super admin only opens the page to choose another one', async () => {
    await Mira('ledger', {}, { status: 201, version: 0 })
    const made = (await boss(base, { name: 'Tara', email: at('Tara') }, { status: 201 })).data
    ids.Tara = made.person.id
    const Tara = client()
    const lost = made.password
    const given = await act('boss', 'Tara', 'PUT', '/password', {})
    assert.match(given.password, /^[a-z]+-[a-z]+-\d{4}$/)
    // The first one got lost, and does not work any more.
    await signIn(Tara, 'Tara', lost, 401)
    const { data } = await signIn(Tara, 'Tara', given.password)
    assert.equal(data.me.temporary, true)
    for (const path of ['bootstrap', 'ledger/changes', 'me', 'backups/export', 'assistant/settings']) {
      const { error } = await Tara(path, null, { status: 403 })
      assert.equal(error.code, 'NEW_PASSWORD')
    }
    // It is still an account that nobody uses, so it can be given again.
    const chosen = await act('boss', 'Tara', 'PUT', '/password', { password: 'Chosen-by-boss' })
    assert.equal(chosen.password, 'Chosen-by-boss')
    await Tara('auth/session', null, { status: 401 })
    await signIn(Tara, 'Tara', 'Chosen-by-boss')
    const choose = (secret, status) =>
      Tara('me/first-password', { password: secret }, { method: 'PUT', status })
    await choose('Chosen-by-boss', 422)
    assert.equal((await choose(password)).data.me.temporary, false)
    await Tara('me')
    await choose('Something-else-1', 409)
    // Whoever knew the given one is out, and nobody can give another.
    await signIn(client(), 'Tara', 'Chosen-by-boss', 401)
    for (const body of [{}, { password: 'Chosen-by-boss' }]) {
      const { code, message } = await act('boss', 'Tara', 'PUT', '/password', body, { status: 409 })
      assert.equal(code, 'IN_USE')
      assert.match(message, /^Only Tara can choose a new password/)
    }
    await Tara('auth/session')
    const stored = JSON.stringify([
      await store.users.find().select('+password').lean(),
      await store.audit.find().lean(),
    ])
    for (const secret of [password, given.password, 'Chosen-by-boss']) assert.ok(!stored.includes(secret))
  })

  await t.test('switching off and signing out everywhere end every session', async () => {
    const second = client()
    await signIn(second, 'Mira')
    await act('boss', 'Mira', 'DELETE', '/sessions')
    for (const device of [Mira, second]) await device('auth/session', null, { status: 401 })
    await signIn(Mira, 'Mira')
    await act('boss', 'Mira', 'PUT', '/access', { on: false })
    await Mira('auth/session', null, { status: 401 })
    // An app from before there were suspended accounts shows only these words.
    const { error } = await signIn(Mira, 'Mira', password, 403)
    assert.deepEqual([error.code, error.message], ['SUSPENDED', 'This account is suspended.'])
    await act('boss', 'Mira', 'PUT', '/access', { on: true })
    await signIn(Mira, 'Mira')
  })

  await t.test(
    'deleting hides an account, restoring brings all of it back, erasing leaves nothing',
    async () => {
      const fill = async (person) => {
        const { data } = await person('imports/validate', { ledger: sample() }, { version: 0 })
        await person('imports/' + data.importId + '/commit', { confirmed: true }, { status: 201, version: 0 })
      }
      await fill(Noor)
      const rows = await store.entries.countDocuments({})
      const { person } = await act('boss', 'Noor', 'DELETE', '')
      assert.match(person.erasedOn, /^\d{4}-\d\d-\d\d$/)
      await signIn(Noor, 'Noor', password, 401)
      await act('boss', 'Noor', 'PUT', '/access', { on: true }, { status: 409 })
      // Nothing of a deleted account is erased early.
      await eraseAccounts(store)
      await act('boss', 'Noor', 'POST', '/restore', {})
      await signIn(Noor, 'Noor')
      assert.equal((await Noor('ledger/changes?since=')).data.ledger.rows.length, sample().rows.length)
      assert.equal(await store.entries.countDocuments({}), rows)
      await act('boss', 'Noor', 'POST', '/erase', {}, { status: 409 })

      await act('boss', 'Noor', 'DELETE', '')
      await act('boss', 'Noor', 'POST', '/erase', {})
      await boss(`${base}/${ids.Noor}`, null, { status: 404 })
      assert.equal(await store.entries.countDocuments({}), rows - sample().rows.length)
      for (const [name, field] of [
        ['ledgers', 'owner'],
        ['operations', 'owner'],
        ['sessions', 'user'],
        ['users', '_id'],
      ])
        assert.equal(await store[name].countDocuments({ [field]: ids.Noor }), 0, name)
      // Mira's own ledger is still there, and the address is free again.
      assert.equal(await store.ledgers.countDocuments({ owner: ids.Mira }), 1)
      ids.Noor = (await join(boss, Noor, { name: 'Noor', email: at('Noor'), password })).id
    }
  )

  await t.test('after 30 days a deleted account goes by itself', async () => {
    await act('boss', 'Noor', 'DELETE', '')
    const removed = new Date(Date.now() - 31 * 86400000)
    await store.users.updateOne({ _id: ids.Noor }, { $set: { removed } })
    await boss(`${base}/${ids.Noor}`, null, { status: 404 })
    await eraseAccounts(store)
    assert.equal(await store.users.countDocuments({ _id: ids.Noor }), 0)
  })

  await t.test('the history names who did what, and nothing that people did themselves', async () => {
    const { events } = (await boss(`${base}/${ids.Mira}/history`)).data
    assert.deepEqual(
      events.map(({ action }) => action),
      ['lift', 'suspend', 'devices', 'create']
    )
    assert.deepEqual([events[0].by, events.at(-1).by, events[0].name], ['', '', 'Mira'])
    // Their owner reads the same, without names.
    assert.deepEqual(
      (await Mira('me/history')).data.events,
      events.map(({ id, action, at }) => ({ id, action, at }))
    )
    const all = (await boss('admin/history')).data.events
    assert.ok(all.some(({ action, name }) => action === 'erase' && name === 'A deleted account'))
  })

  /** Where a code is `expected` it may take a while on a busy computer. Otherwise a second without one is enough. */
  const forgot = async (email, expected = true) => {
    const sent = messages.length
    const { data } = await client()('auth/recovery', { email }, { status: 202 })
    assert.deepEqual(data, { by: 'mobile', wait: 60 })
    for (let i = 0; i < (expected ? 600 : 40) && messages.length === sent; i++)
      await new Promise((done) => setTimeout(done, 25))
    return messages.length > sent ? messages.at(-1) : null
  }
  const check = (code, status, email = at('Mira')) =>
    client()('auth/recovery/check', { email, code }, { status })
  /** Mira changes her own number. */
  const number = async (phone) =>
    Mira('me', { phone }, { method: 'PATCH', version: (await Mira('me')).data.revision })
  const other = (code) => String((Number(code) + 1) % 1000000).padStart(6, '0')

  await t.test(
    'a forgotten password: the code goes to the number in the account and works once',
    async () => {
      assert.equal(await forgot(at('Mira'), false), null, 'there is no number yet')
      assert.equal(await forgot('nobody@example.test', false), null)
      // On a server that sends text messages, the number opens the account. So only its owner may change it.
      const change = await act('boss', 'Mira', 'PATCH', '', { phone: '9876543210' }, { status: 409 })
      assert.equal(change.code, 'IN_USE')
      await number('+91 98765-43210')
      const { to, code } = await forgot(at('Mira'))
      assert.equal(to, '9876543210')
      assert.match(code, /^\d{6}$/)
      assert.ok(!JSON.stringify(await store.codes.find().lean()).includes(code))
      await check(other(code), 422)
      await check(code, 422, 'nobody@example.test')
      const { token } = (await check(code)).data
      await check(code, 422)
      const next = 'Remembered-' + randomUUID()
      const complete = (status) => client()('auth/recovery/complete', { token, password: next }, { status })
      await complete()
      await complete(422)
      await Mira('auth/session', null, { status: 401 })
      await signIn(Mira, 'Mira', password, 401)
      await signIn(Mira, 'Mira', next)
      await Mira('me/password', { password, currentPassword: next }, { method: 'PUT' })
    }
  )

  await t.test('codes are few, short-lived and cannot be guessed', async () => {
    assert.equal(await forgot(at('Mira'), false), null, 'only one a minute')
    /** As if the last code had been sent a minute earlier. */
    const rest = async () => {
      const { sent } = await store.codes.findById(ids.Mira).lean()
      const earlier = sent.map((at) => new Date(at.getTime() - 60000))
      await store.codes.updateOne({ _id: ids.Mira }, { $set: { sent: earlier } })
    }
    await rest()
    const first = await forgot(at('Mira'))
    const wrong = await Promise.all(Array.from({ length: 12 }, () => check(other(first.code), 422)))
    assert.equal(wrong.length, 12)
    await check(first.code, 422)
    await rest()
    const second = await forgot(at('Mira'))
    await store.codes.updateOne({ _id: ids.Mira }, { $set: { until: new Date(Date.now() - 1) } })
    await check(second.code, 422)
    for (const more of [true, true, false]) {
      await rest()
      assert.equal(!!(await forgot(at('Mira'), more)), more, 'five a day')
    }
  })

  await t.test('a new number or a deleted account takes the code away', async () => {
    const start = async () => {
      await store.codes.deleteMany({})
      return (await forgot(at('Mira'))).code
    }
    const before = await start()
    await signIn(Mira, 'Mira')
    await number('9876543211')
    await check(before, 422)
    const { token } = (await check(await start())).data
    await act('boss', 'Mira', 'DELETE', '')
    await client()('auth/recovery/complete', { token, password }, { status: 422 })
    assert.equal(await forgot(at('Mira'), false), null)
    await act('boss', 'Mira', 'POST', '/restore', {})
    assert.equal((await read('Mira')).phone, '9876543211')
  })

  await t.test('without a way to send codes the app says so', async () => {
    const { codes } = config
    delete config.codes
    const ask = async (status) =>
      (await client()('auth/recovery', { email: at('Mira') }, { status })).error.code
    assert.equal(await ask(503), 'CODES_OFF')
    config.codes = codes
    config.codesPerAddress = undefined
    assert.equal(await ask(429), 'RATE_LIMIT', 'ten from one address, whoever they are for')
  })
})

test('how messages leave', async () => {
  const asked = []
  const answers = [
    { return: true },
    { return: false, message: ['Complete one transaction of 100 INR first'] },
  ]
  const transport = async (url, options) => {
    asked.push([new URL(url), options.headers])
    return { ok: true, json: async () => answers.shift() }
  }
  const { codes, deliver } = createMessages(
    { SMS_PROVIDER: 'fast2sms', FAST2SMS_API_KEY: 'key' },
    { transport }
  )
  assert.equal(deliver, undefined)
  await codes.send('9876543210', '012345')
  const [[url, headers]] = asked
  assert.equal(url.origin + url.pathname, 'https://www.fast2sms.com/dev/bulkV2')
  assert.equal(url.searchParams.get('numbers'), '9876543210')
  assert.match(url.searchParams.get('message'), /^012345 is your MoneyManager code/)
  assert.deepEqual(headers, { authorization: 'key' })
  assert.ok(!url.href.includes('key='))
  await assert.rejects(codes.send('9876543210', '012345'), /100 INR/)

  const mails = []
  const smtp = { sendMail: async (mail) => mails.push(mail) }
  const mail = createMessages({ SMTP_URL: 'smtp://x', MAIL_FROM: 'a@example.test' }, { smtp })
  await mail.codes.send('b@example.test', '654321')
  await mail.deliver('b@example.test', 'https://example.test/account/verify#x')
  assert.deepEqual([mail.codes.by, mails.length, mails[0].to], ['email', 2, 'b@example.test'])

  const lines = []
  const print = (line) => lines.push(line)
  await createMessages({ SMS_PROVIDER: 'window' }, { print }).codes.send('9876543210', '111222')
  assert.match(lines[0], /3210: 111222/)
  assert.equal(createMessages({}).codes, undefined)
  assert.equal(createMessages({}).warning, '')
  // Email comes first, because text messages cost money.
  const both = {
    SMS_PROVIDER: 'fast2sms',
    FAST2SMS_API_KEY: 'key',
    SMTP_URL: 'smtp://x',
    MAIL_FROM: 'a@b.test',
  }
  assert.equal(createMessages(both, { smtp }).codes.by, 'email')
  // Settings that are not finished send nothing and say why. Signing in still works, and so do codes by email.
  for (const env of [
    { SMS_PROVIDER: 'other' },
    { SMS_PROVIDER: 'fast2sms', FAST2SMS_API_KEY: '' },
    { SMS_PROVIDER: 'window', NODE_ENV: 'production' },
  ]) {
    const { codes, warning } = createMessages(env)
    assert.equal(codes, undefined)
    assert.match(warning, /SMS_PROVIDER/)
    const withMail = { ...env, SMTP_URL: 'smtp://x', MAIL_FROM: 'a@example.test' }
    assert.equal(createMessages(withMail, { smtp }).codes.by, 'email')
  }
})
