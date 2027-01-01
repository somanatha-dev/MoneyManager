// A code by email at sign-in: who needs one, what a right one opens, and that nobody is ever kept out for good.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { startTest, createClient } = require('../db/testStore')
const { eraseAccount } = require('../db/cleaner')
const { digest } = require('../middlewares/access')
const { makeSuperAdmin } = require('./identity')
const { createMessages } = require('./messages')
const { makeRecoveryCodes, readLoginCodes, recoveryCodesLeft } = require('./signin')
const { hiddenEmail } = require('../../../Frontend/src/domain/people.js')

const minute = 60000
const day = 1440 * minute
const app = 'android 2.0.0 (12)'
const chrome =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36'

test('LOGIN_CODES says who needs a code, and a mistake in it keeps nobody out', () => {
  const people = ['Super admin', 'Member'].map((role) => ({ role }))
  const asked = (LOGIN_CODES, signInCode = () => {}) => {
    const { needsCode, warning } = readLoginCodes({ LOGIN_CODES }, { signInCode })
    return [people.map((u) => !!needsCode?.(u)), !!warning]
  }
  const nobody = [false, false]
  for (const [setting, who, warned] of [
    [undefined, nobody, false],
    ['', nobody, false],
    ['off', nobody, false],
    ['super', [true, false], false],
    [' Super ', [true, false], false],
    // The word of version 2. Whoever still has it in the settings is not left without codes.
    ['admins', [true, false], false],
    ['everyone', [true, true], false],
    ['everybody', nobody, true],
    ['constructor', nobody, true],
  ])
    assert.deepEqual(asked(setting), [who, warned], setting)
  // Without a way to send emails, nobody could get in.
  assert.deepEqual(asked('everyone', null), [nobody, true])
  assert.deepEqual(asked('off', null), [nobody, false])
  assert.equal(hiddenEmail('ravi.nair@example.com'), 'r•••@example.com')
})

test('the email has the code, says where it was asked for, and warns', async () => {
  const sent = []
  const env = { SMTP_URL: 'smtp://127.0.0.1:1025', MAIL_FROM: 'MoneyManager <no-reply@money.test>' }
  const { signInCode } = createMessages(env, { smtp: { sendMail: async (mail) => sent.push(mail) } })
  await signInCode('a@example.test', '012345', 'Chrome on Windows')
  assert.match(sent[0].text, /^ {4}012345$/m)
  assert.match(sent[0].text, /entered your password on Chrome on Windows\. If that was not you/)
  assert.match(sent[0].text, /never ask for it by phone or message/)
  assert.ok(!sent[0].subject.includes('012345'))
  assert.equal(createMessages({}).signInCode, undefined)
})

/** A server where everybody needs a code, and one member. */
async function stage(t) {
  const test = await startTest({ needsCode: () => true })
  t.after(test.close)
  const { config, owner, store, messages } = test
  const lastCode = (email = owner.email) => messages.findLast(({ to, code }) => to === email && code)?.code
  const client = (options = { app }) => createClient(config, options)
  const login = (phone, who = owner, device = { name: 'Pixel' }, status = 202) =>
    phone('auth/sessions', { email: who.email, password: who.password, device }, { status })
  const enter = (phone, ticket, code, more = {}, status = 201) =>
    phone('auth/sessions/code', { ticket, code, device: { name: 'Pixel' }, ...more }, { status })
  /** All the way in, on a new phone. Gives back the key of the device. */
  async function signIn(phone, who = owner) {
    const { ticket } = (await login(phone, who)).data
    return (await enter(phone, ticket, lastCode(who.email))).data.device
  }
  /** As if the last code had been asked for a while ago. */
  const later = (time = minute) =>
    store.signincodes.updateMany(
      {},
      [{ $set: { sent: { $map: { input: '$sent', in: { $subtract: ['$$this', time] } } } } }],
      { updatePipeline: true }
    )
  const boss = client()
  await signIn(boss, test.boss)
  const mira = { name: 'Mira', email: 'mira@example.test', password: 'Test-' + randomUUID() }
  const made = await boss('admin/people', { name: mira.name, email: mira.email }, { status: 201 })
  mira.id = made.data.person.id
  mira.given = made.data.password
  return { ...test, chief: test.boss, boss, mira, client, login, enter, signIn, lastCode, later }
}

test('a right password alone opens nothing', async (t) => {
  const { store, owner, client, login, enter, lastCode, messages, mira, boss } = await stage(t)
  await t.test('it leads to a code, and the code opens the account once', async () => {
    await store.signincodes.deleteMany({})
    const phone = client()
    const before = await store.sessions.countDocuments()
    const { data } = await login(phone)
    assert.deepEqual(Object.keys(data).sort(), ['spare', 'step', 'ticket', 'to', 'wait'])
    assert.deepEqual([data.step, data.to, data.wait, data.spare], ['code', 'o•••@example.test', 60, false])
    assert.equal(messages.at(-1).where, 'a phone')
    // The ticket is no key, and nothing has been signed in.
    await phone('me', null, { status: 401 })
    assert.equal(await store.sessions.countDocuments(), before)
    const tokens = await store.tokens.find().lean()
    assert.ok(!JSON.stringify(tokens).includes(data.ticket))
    const code = lastCode()
    const wrong = String((Number(code) + 1) % 1000000).padStart(6, '0')
    const refused = await enter(phone, data.ticket, wrong, {}, 422)
    assert.equal(refused.error.code, 'CODE')
    const { data: done } = await enter(phone, data.ticket, code)
    assert.deepEqual([done.me.email, done.token.length, done.device.length], [owner.email, 43, 43])
    assert.equal((await phone('me')).data.email, owner.email)
    // Neither the ticket nor the code works a second time.
    assert.equal((await enter(client(), data.ticket, code, {}, 422)).error.code, 'TICKET')
    const next = (await login(client())).data.ticket
    assert.equal((await enter(client(), next, code, {}, 422)).error.code, 'CODE')
  })

  await t.test('a wrong password still says the same as before', async () => {
    const phone = client()
    const count = messages.length
    for (const email of [owner.email, 'nobody@example.test'])
      assert.equal(
        (await phone('auth/sessions', { email, password: 'wrong-one' }, { status: 401 })).error.code,
        'SIGN_IN'
      )
    assert.equal(messages.length, count)
  })

  await t.test('whoever was given a password proves the address with the first code', async () => {
    const phone = client()
    const listed = async () => (await boss('admin/people')).data.people.find(({ id }) => id === mira.id)
    assert.equal((await listed()).verified, false)
    const { ticket } = (await login(phone, { ...mira, password: mira.given })).data
    const { me } = (await enter(phone, ticket, lastCode(mira.email))).data
    assert.deepEqual([me.verified, me.temporary], [true, true])
    assert.equal((await listed()).verified, true)
    await phone('me/first-password', { password: mira.password }, { method: 'PUT' })
    assert.equal((await phone('me')).data.temporary, false)
  })

  await t.test('the code of one person never opens the account of another', async () => {
    await store.signincodes.deleteMany({})
    const [one, two] = [client(), client()]
    const mine = (await login(one, mira)).data.ticket
    const theirs = (await login(two)).data.ticket
    if (lastCode(mira.email) !== lastCode()) await enter(one, mine, lastCode(), {}, 422)
    await enter(two, theirs, lastCode())
    await enter(one, mine, lastCode(mira.email))
    assert.equal((await one('me')).data.email, mira.email)
    // A ticket that nobody has given out, or one for something else.
    await enter(client(), 'x'.repeat(43), '123456', {}, 422)
  })

  await t.test('ten right codes at once make one session', async () => {
    await store.signincodes.deleteMany({})
    const { ticket } = (await login(client())).data
    const before = await store.sessions.countDocuments()
    const code = lastCode()
    const answers = await Promise.all(
      Array.from({ length: 10 }, () => enter(client(), ticket, code, {}, [201, 422]))
    )
    assert.equal(answers.filter(({ data }) => data).length, 1)
    assert.equal(await store.sessions.countDocuments(), before + 1)
  })

  await t.test('five guesses, then only a new code helps', async () => {
    await store.signincodes.deleteMany({})
    const phone = client()
    const { ticket } = (await login(phone)).data
    const code = lastCode()
    const wrong = String((Number(code) + 1) % 1000000).padStart(6, '0')
    for (let i = 0; i < 5; i++) await enter(phone, ticket, wrong, {}, 422)
    await enter(phone, ticket, code, {}, 422)
    // It opens nothing any more, so nobody has to wait a minute for the next one.
    const { data } = await phone('auth/sessions/code/again', { ticket }, { status: 202 })
    assert.deepEqual([data.wait, data.problem], [60, undefined])
    assert.notEqual(lastCode(), undefined)
    await enter(phone, ticket, lastCode())
  })
})

test('a ticket ends when it is too old, or when access ends in the meantime', async (t) => {
  const { store, client, login, enter, lastCode, mira, boss } = await stage(t)
  mira.password = mira.given
  const change = async (name, happen) => {
    await store.signincodes.deleteMany({})
    const phone = client()
    const { ticket } = (await login(phone, mira)).data
    const code = lastCode(mira.email)
    await happen()
    const { error } = await enter(phone, ticket, code, {}, 422)
    assert.ok(['TICKET', 'CODE'].includes(error.code), name)
    await phone('auth/sessions/code/again', { ticket }, { status: [202, 422] })
  }
  const person = async () => (await boss('admin/people/' + mira.id)).data
  const act = async (path, body, method) =>
    boss('admin/people/' + mira.id + path, body, { method, version: (await person()).revision })
  await change('the ticket is too old', () =>
    store.tokens.updateMany({}, { $set: { expires: new Date(Date.now() - 1000) } })
  )
  await change('the code is too old', () =>
    store.signincodes.updateMany({}, { $set: { until: new Date(Date.now() - 1000) } })
  )
  await change('access was switched off', () => act('/access', { on: false }, 'PUT'))
  await act('/access', { on: true }, 'PUT')
  await change('signed out everywhere', () => act('/sessions', null, 'DELETE'))
  await change('another address', () => act('', { email: 'mira2@example.test' }, 'PATCH'))
  await act('', { email: mira.email }, 'PATCH')
  await change('another password', async () => {
    mira.password = (await act('/password', {}, 'PUT')).data.password
  })
})

test('nobody is flooded with emails, and nobody waits for one that was never sent', async (t) => {
  const { store, config, client, login, enter, lastCode, later, messages, signIn } = await stage(t)
  await t.test('one a minute, and the one before still works', async () => {
    await store.signincodes.deleteMany({})
    const phone = client()
    await login(phone)
    const code = lastCode()
    const count = messages.length
    // Somebody loads the page again and types everything once more.
    const { data } = await login(phone)
    assert.ok(data.wait > 50 && data.wait <= 60 && !data.problem)
    const again = await phone('auth/sessions/code/again', { ticket: data.ticket }, { status: 202 })
    assert.ok(again.data.wait > 50)
    assert.equal(messages.length, count)
    await enter(phone, data.ticket, code)
  })

  await t.test('ten a day', async () => {
    await store.signincodes.deleteMany({})
    const phone = client()
    const { ticket } = (await login(phone)).data
    for (let i = 1; i < 10; i++) {
      await later()
      assert.equal(
        (await phone('auth/sessions/code/again', { ticket }, { status: 202 })).data.problem,
        undefined
      )
    }
    await later()
    const count = messages.length
    const { data } = await phone('auth/sessions/code/again', { ticket }, { status: 202 })
    assert.deepEqual([data.problem, data.wait, messages.length], ['limit', 0, count])
    // The last one still opens the account, and tomorrow there are new ones.
    await enter(phone, ticket, lastCode())
    await later(day)
    assert.equal((await login(client())).data.problem, undefined)
  })

  await t.test('without emails it says so at once, and tries again without waiting', async () => {
    await store.signincodes.deleteMany({})
    const { signInCode } = config
    const said = t.mock.method(console, 'error', () => {})
    config.signInCode = async () => {
      throw Error('Brevo: 500')
    }
    const phone = client()
    const { data } = await login(phone)
    assert.deepEqual([data.problem, data.wait, data.spare], ['mail', 0, false])
    assert.match(said.mock.calls[0].arguments.join(' '), /Brevo: 500/)
    config.signInCode = signInCode
    said.mock.restore()
    const again = await phone('auth/sessions/code/again', { ticket: data.ticket }, { status: 202 })
    assert.deepEqual([again.data.problem, again.data.wait], [undefined, 60])
    await enter(phone, data.ticket, lastCode())
  })

  await t.test('a code for a forgotten password can be on its way at the same time', async () => {
    await store.signincodes.deleteMany({})
    await store.users.updateMany({}, { $set: { verified: true } })
    config.codes = { by: 'email', send: async (to, forgotten) => messages.push({ to, forgotten }) }
    const phone = client()
    const { ticket } = (await login(phone)).data
    await phone('auth/recovery', { email: 'owner@example.test' }, { status: 202 })
    while (!messages.at(-1).forgotten) await new Promise((done) => setTimeout(done, 20))
    const { forgotten } = messages.at(-1)
    if (forgotten !== lastCode()) await enter(phone, ticket, forgotten, {}, 422)
    await enter(phone, ticket, lastCode())
    await phone('auth/recovery/check', { email: 'owner@example.test', code: forgotten })
  })
  await signIn(client())
})

/** A browser with its cookies, as in life. */
function browser(config) {
  const jar = new Map()
  let csrf
  const ask = async (method, path, body, status = 200) => {
    const response = await fetch(config.origin + '/api/v1' + path, {
      method,
      headers: {
        'User-Agent': chrome,
        Cookie: [...jar].map((pair) => pair.join('=')).join('; '),
        ...(method === 'GET' ? {} : { Origin: config.origin, 'X-CSRF-Token': csrf }),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body && JSON.stringify(body),
    })
    for (const cookie of response.headers.getSetCookie()) {
      const [name, value] = cookie.split(';')[0].split('=')
      if (value) jar.set(name, value)
      else jar.delete(name)
    }
    const answer = await response.json()
    assert.equal(response.status, status, path + ' ' + JSON.stringify(answer.error))
    return answer.data ?? answer.error
  }
  return { ask, jar, start: async () => (csrf = (await ask('GET', '/auth/csrf')).csrf) }
}

/** The cookie of the one account that is signed in here. Its name ends with the id of the account. */
const ownCookie = (jar, name) => [...jar.keys()].find((key) => key.startsWith(name + '_'))

test('a device that has entered a code is known, for as long as it should be', async (t) => {
  const stageOf = await stage(t)
  const { store, config, owner, chief, messages, client, login, enter, signIn, lastCode, boss, mira } =
    stageOf
  /** Another phone of the same person. */
  const mine = client()
  await signIn(mine)
  const credentials = () => ({ email: owner.email, password: owner.password })
  const fresh = () => store.signincodes.deleteMany({})
  async function known(remember = true) {
    await fresh()
    const { ask, jar, start } = browser(config)
    await start()
    const { ticket } = await ask('POST', '/auth/sessions', credentials(), 202)
    assert.equal(messages.at(-1).where, 'Chrome on Windows')
    assert.ok(!ownCookie(jar, 'mm_sid') && !ownCookie(jar, 'mm_device'))
    await ask('POST', '/auth/sessions/code', { ticket, code: lastCode(), remember }, 201)
    return { ask, jar }
  }

  await t.test('a browser for thirty days, also after signing out', async () => {
    const { ask, jar } = await known()
    await ask('DELETE', '/auth/session')
    const cookie = ownCookie(jar, 'mm_device')
    const key = jar.get(cookie)
    // Signed out, it is still in the list, or nobody could make it forgotten.
    const listed = async () => (await mine('auth/devices')).data.devices.filter((x) => x.knownUntil)
    const [{ name, current, knownUntil, ...rest }] = await listed()
    assert.deepEqual([name, current, (await listed()).length], ['Chrome on Windows', false, 1])
    assert.ok(Math.abs(Date.parse(knownUntil) - Date.now() - 30 * day) < 2 * day)
    assert.ok(Math.abs(Date.parse(rest.seen) - Date.parse(rest.first)) < 2 * minute)
    await ask('POST', '/auth/sessions', credentials(), 201)
    assert.equal((await listed()).length, 0)
    // The key changes, and the old one is worth nothing.
    assert.notEqual(jar.get(cookie), key)
    const thief = browser(config)
    await thief.start()
    thief.jar.set(cookie, key)
    await thief.ask('POST', '/auth/sessions', credentials(), 202)
    const device = { secret: digest(jar.get(cookie)) }
    const { trustedUntil } = await store.devices.findOne(device).lean()
    assert.ok(Math.abs(trustedUntil - Date.now() - 30 * day) < minute)
    await store.devices.updateOne(device, { $set: { trustedUntil: new Date(Date.now() - 1000) } })
    await ask('POST', '/auth/sessions', credentials(), 202)
  })

  await t.test('a remembered browser can be made forgotten from somewhere else', async () => {
    const { ask } = await known()
    await ask('DELETE', '/auth/session')
    const { devices } = (await mine('auth/devices')).data
    const { id } = devices.find((x) => x.knownUntil)
    await mine('auth/devices/' + id, null, { method: 'DELETE' })
    await ask('POST', '/auth/sessions', credentials(), 202)
  })

  await t.test('only if somebody wants that, because others may use it too', async () => {
    const { ask } = await known(false)
    await ask('GET', '/me')
    await ask('DELETE', '/auth/session')
    await ask('POST', '/auth/sessions', credentials(), 202)
  })

  await t.test('a phone until it signs out', async () => {
    await fresh()
    const phone = client()
    const key = await signIn(phone)
    // Its session has ended by itself, because it was not used for a month.
    await store.sessions.deleteMany({ app: '2.0.0 (12)' })
    const { data } = await login(phone, owner, { name: 'Pixel', key }, 201)
    await phone('auth/session', null, { method: 'DELETE' })
    await login(phone, owner, { name: 'Pixel', key: data.device }, 202)
    // Its key does not help anybody with another account.
    await login(phone, { ...mira, password: mira.given }, { name: 'Pixel', key: data.device }, 202)
    await signIn(boss, chief)
  })

  await t.test('a new password: this device goes on, all others need a code', async () => {
    await fresh()
    const [here, there] = [client(), client()]
    const other = await signIn(there)
    await fresh()
    const key = await signIn(here)
    const next = 'Test-' + randomUUID()
    await here('me/password', { password: next, currentPassword: owner.password }, { method: 'PUT' })
    owner.password = next
    await login(there, owner, { name: 'Pixel', key: other }, 202)
    await login(here, owner, { name: 'Pixel', key }, 201)
  })

  await t.test('a forgotten password: one code is enough', async () => {
    await store.users.updateMany({}, { $set: { verified: true } })
    config.codes = { by: 'email', send: async (to, forgotten) => messages.push({ to, forgotten }) }
    const token = async (ask) => {
      await store.codes.deleteMany({})
      messages.push({})
      await ask('/auth/recovery', { email: owner.email }, 202)
      while (!messages.at(-1).forgotten) await new Promise((done) => setTimeout(done, 20))
      return (await ask('/auth/recovery/check', { email: owner.email, code: messages.at(-1).forgotten }))
        .token
    }
    const { ask, start } = browser(config)
    await start()
    const post = (path, body, status) => ask('POST', path, body, status)
    owner.password = 'Test-' + randomUUID()
    await post('/auth/recovery/complete', { token: await token(post), password: owner.password })
    await post('/auth/sessions', credentials(), 201)
    // That was for this moment, and not for thirty days.
    const [{ trustedUntil }] = await store.devices.find({ channel: 'web' }).lean()
    assert.ok(trustedUntil - Date.now() <= 15 * minute)

    const phone = client()
    const call = async (path, body, status = 200) => (await phone(path.slice(1), body, { status })).data
    owner.password = 'Test-' + randomUUID()
    const body = { token: await token(call), password: owner.password, device: { name: 'Pixel' } }
    const { device: key } = await call('/auth/recovery/complete', body)
    await login(phone, owner, { name: 'Pixel', key }, 201)
    // Version 1 gets the answer that it knows.
    const old = client({})
    const ask1 = async (path, body, status = 200) => (await old(path.slice(1), body, { status })).data
    owner.password = 'Test-' + randomUUID()
    const answer = await ask1('/auth/recovery/complete', {
      token: await token(ask1),
      password: owner.password,
    })
    assert.deepEqual(answer, { ok: true })
  })

  await t.test('every way to end access ends the trust as well', async () => {
    await fresh()
    await signIn(boss, chief)
    const person = async () => (await boss('admin/people/' + mira.id)).data
    const act = async (path, body, method) =>
      boss('admin/people/' + mira.id + path, body, { method, version: (await person()).revision })
    const who = { ...mira, password: mira.given }
    const ends = async (happen) => {
      await fresh()
      const phone = client()
      const key = await signIn(phone, who)
      await happen(phone)
      await fresh()
      await login(phone, who, { name: 'Pixel', key }, 202)
    }
    await ends(() => act('/sessions', null, 'DELETE'))
    await ends(async () => {
      await act('/access', { on: false }, 'PUT')
      await act('/access', { on: true }, 'PUT')
    })
    await ends(async () => {
      await act('', { email: 'mira3@example.test' }, 'PATCH')
      who.email = 'mira3@example.test'
    })
    await ends(async () => {
      who.password = (await act('/password', {}, 'PUT')).data.password
    })
  })

  await t.test('version 1 is asked to update, and stays signed in until then', async () => {
    const { needsCode } = config
    const old = client({})
    config.needsCode = undefined
    await old('auth/sessions', credentials(), { status: 201 })
    config.needsCode = needsCode
    const { error } = await old('auth/sessions', credentials(), { status: 400 })
    assert.equal(error.code, 'UPDATE_APP')
    await old('me')
    // Whoever does not need a code gets in with it, as before.
    config.needsCode = (u) => u.role === 'Super admin'
    await old('auth/sessions', credentials(), { status: 201 })
    config.needsCode = needsCode
  })

  await t.test('the super admin sees who still has version 1, once there is a newer one', async () => {
    const { needsCode } = config
    config.needsCode = undefined
    const phone = client()
    await login(phone, chief, { name: 'Pixel' }, 201)
    const [{ _id }] = await store.users.find({ _id: mira.id }).lean()
    const read = async () =>
      (await phone('admin/people')).data.people.find(({ id }) => id === String(_id)).oldApp
    await store.sessions.create({
      _id: digest('old'),
      user: _id,
      epoch: 0,
      channel: 'native',
      created: new Date(),
      expires: new Date(Date.now() + day),
    })
    assert.equal(await read(), undefined)
    config.release = { latest: { version: '2.0.0', build: 2 }, minimum: { build: 0 }, url: '', notes: '' }
    assert.equal(await read(), true)
    await store.sessions.updateOne({ _id: digest('old') }, { $set: { app: '2.0.0 (2)' } })
    assert.equal(await read(), undefined)
    config.needsCode = needsCode
  })
})

test('confirming a password needs no code, and is no new sign-in', async (t) => {
  const { store, chief, boss, messages } = await stage(t)
  await store.sessions.updateMany({}, { $set: { created: new Date(Date.now() - 3600000) } })
  const details = { name: 'New', email: 'new@example.test' }
  await boss('admin/people', details, { status: 403 })
  const [sessions, count] = [await store.sessions.countDocuments(), messages.length]
  await boss('auth/confirm', { password: 'not-the-one' }, { status: 403 })
  await boss('admin/people', details, { status: 403 })
  await boss('auth/confirm', { password: chief.password })
  await boss('admin/people', details, { status: 201 })
  assert.deepEqual([await store.sessions.countDocuments(), messages.length], [sessions, count])
  await store.sessions.updateMany({}, { $set: { confirmed: new Date(Date.now() - 16 * minute) } })
  await boss('admin/people', { ...details, email: 'n2@example.test' }, { status: 403 })
})

test('ten codes on paper open the account when no email comes', async (t) => {
  const { store, chief, boss, client, login, enter, signIn, lastCode, mira, config } = await stage(t)
  const make = async () => (await boss('me/recovery-codes', null, { method: 'POST', status: 201 })).data.codes
  const left = async () => (await boss('me/recovery-codes')).data.left
  assert.equal(await left(), 0)
  const old = await make()
  const codes = await make()
  assert.equal(new Set([...old, ...codes]).size, 20)
  for (const code of codes) assert.match(code, /^(?:[2-9A-HJ-NP-Z]{4}-){3}[2-9A-HJ-NP-Z]{4}$/)
  const kept = JSON.stringify(await store.recoverycodes.find().lean())
  assert.ok(!codes.some((code) => kept.includes(code.replaceAll('-', ''))))

  t.mock.method(console, 'error', () => {})
  const { signInCode } = config
  config.signInCode = async () => {
    throw Error('down')
  }
  const phone = client()
  const { data } = await login(phone, chief)
  assert.deepEqual([data.problem, data.spare], ['mail', true])
  // The ones from before were replaced.
  await enter(phone, data.ticket, old[0], {}, 422)
  // However somebody types it from the paper.
  await enter(phone, data.ticket, ' ' + codes[0].toLowerCase().replaceAll('-', ' ') + ' ')
  assert.equal(await left(), 9)
  const next = (await login(client(), chief)).data.ticket
  await enter(client(), next, codes[0], {}, 422)
  // At the same time, one opens it once.
  const both = await Promise.all([1, 2].map(() => enter(client(), next, codes[1], {}, [201, 422])))
  assert.equal(both.filter(({ data }) => data).length, 1)
  assert.equal(await left(), 8)
  config.signInCode = signInCode

  // They belong to one account, and only the super admin has any.
  const member = client()
  await signIn(member, { ...mira, password: mira.given })
  await member('me/first-password', { password: mira.password }, { method: 'PUT' })
  await member('me/recovery-codes', null, { status: 403 })
  await member('me/recovery-codes', null, { method: 'POST', status: 403 })
  await store.signincodes.deleteMany({})
  const theirs = (await login(client(), mira)).data
  assert.equal(theirs.spare, false)
  await enter(client(), theirs.ticket, codes[2], {}, 422)
  await enter(client(), theirs.ticket, lastCode(mira.email))
  // New ones need the password again.
  await store.sessions.updateMany({}, { $set: { created: new Date(Date.now() - 3600000) } })
  await boss('me/recovery-codes', null, { method: 'POST', status: 403 })

  // The command on the server gives new ones. Whoever was super admin before has none any more.
  const before = await store.users.findOne({ email: chief.email }).lean()
  const details = { email: 'next@example.test', name: 'Next', phone: '9000000003', password: 'Test-next-1' }
  const { id } = await makeSuperAdmin(store, details)
  assert.equal(await recoveryCodesLeft(store, before._id), 0)
  const fromCommand = await makeRecoveryCodes(store, id)
  const again = client()
  const { ticket } = (await login(again, details)).data
  await enter(again, ticket, fromCommand[9])
  assert.equal((await again('me')).data.role, 'Super admin')
  await store.users.updateOne({ _id: id }, { $set: { removed: new Date(0) } })
  await eraseAccount(store, (await store.users.findById(id).lean())._id)
  assert.equal(await store.recoverycodes.countDocuments(), 0)
})
