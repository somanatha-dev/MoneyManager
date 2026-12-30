// Emails: how they leave, how many, and that only the owner of an address gets a code. Nothing is ever really sent.
require('../ai/guard')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { startTest, createClient } = require('../db/testStore')
const { createMailer, limits, watch } = require('./email')
const { createMessages } = require('./messages')

// Made up, and put together here so that nothing that searches the code for secrets takes it for a real one.
const key = ['xkey', 'made', 'up'].join('-')
const host = {
  NODE_ENV: 'production',
  EMAIL_PROVIDER: 'brevo',
  EMAIL_API_KEY: key,
  MAIL_FROM: 'MoneyManager <no-reply@mail.example.test>',
}
const mail = { kind: 'code', to: 'mira@example.test', subject: 'Hello', text: 'Some text' }
const said = (status, body) => ({ ok: status < 300, status, json: async () => body })
const lost = (name) => Object.assign(Error('It took too long'), { name })

/** A pretend Brevo that gives these answers one after another. An error means that no answer came. */
function pretend(...answers) {
  const asked = []
  const transport = async (url, { signal, ...options }) => {
    asked.push({ url, ...options, body: JSON.parse(options.body), signal })
    const answer = answers.shift()
    if (answer instanceof Error) throw answer
    return answer
  }
  return { asked, ...createMailer(host, { transport }) }
}

test('Brevo gets one plain email, and the key only where it belongs', async () => {
  const { asked, send, warning } = pretend(said(201, { messageId: '1' }))
  await send(mail)
  assert.equal(warning, '')
  assert.equal(asked.length, 1)
  const [{ url, method, headers, body, signal }] = asked
  assert.deepEqual([url, method], ['https://api.brevo.com/v3/smtp/email', 'POST'])
  assert.equal(headers['api-key'], key)
  assert.ok(signal instanceof AbortSignal)
  const { headers: more, ...rest } = body
  assert.match(more.idempotencyKey, /^[0-9a-f-]{36}$/)
  assert.deepEqual(rest, {
    sender: { name: 'MoneyManager', email: 'no-reply@mail.example.test' },
    to: [{ email: 'mira@example.test' }],
    subject: 'Hello',
    textContent: 'Some text',
  })
})

test('a space or a new line that was pasted along does no harm', async () => {
  const asked = []
  const transport = async (url, options) => {
    asked.push(options)
    return said(201, {})
  }
  const pasted = Object.fromEntries(Object.entries(host).map(([name, value]) => [name, ` ${value}\n`]))
  const { send, warning } = createMailer(pasted, { transport })
  assert.equal(warning, '')
  await send(mail)
  assert.equal(asked[0].headers['api-key'], key)
})

test('a bad moment is tried once more, and a refusal never', async () => {
  for (const moment of [lost('TimeoutError'), lost('TypeError'), said(503, null), said(500, { code: 'x' })]) {
    const { asked, send } = pretend(moment, said(201, {}))
    await send(mail)
    assert.equal(asked.length, 2)
    assert.equal(asked[0].body.headers.idempotencyKey, asked[1].body.headers.idempotencyKey)
  }
  // Only the first answer got lost, and the email is on its way.
  const twice = pretend(lost('TimeoutError'), said(400, { code: 'duplicate_parameter', message: 'Again' }))
  await twice.send(mail)
  const down = pretend(said(502, null), lost('TimeoutError'), said(201, {}))
  await assert.rejects(down.send(mail), /^Error: Brevo: TimeoutError$/)
  assert.equal(down.asked.length, 2)
  for (const [status, code] of [
    [400, 'invalid_parameter'],
    [400, 'duplicate_parameter'],
    [401, 'unauthorized'],
    [402, 'not_enough_credits'],
    [429, 'too_many_requests'],
  ]) {
    const { asked, send } = pretend(said(status, { code, message: 'No.' }), said(201, {}))
    await assert.rejects(send(mail), new RegExp(`^Error: Brevo: ${status} ${code} No\\.$`))
    assert.equal(asked.length, 1)
  }
})

test('once a day Brevo is asked whether it would still send, and nobody gets anything', async () => {
  const refused = said(401, { code: 'unauthorized', message: 'Key not found' })
  const { asked, check } = pretend(said(201, {}), refused, refused, said(201, {}))
  const lines = []
  const waits = []
  const step = () => new Promise((done) => setTimeout(done, 5))
  const { state, stop } = watch(check, {
    log: (line) => lines.push(line),
    wait: (next, time) => {
      waits.push({ next, time })
      return {}
    },
  })
  assert.equal(state(), 'checking')
  await step()
  assert.equal(state(), 'ok')
  const [{ body }] = asked
  assert.equal(body.headers['X-Sib-Sandbox'], 'drop')
  assert.deepEqual(body.to, [{ email: 'no-reply@mail.example.test' }])
  const seen = []
  for (let i = 0; i < 3; i++) {
    waits.at(-1).next()
    await step()
    seen.push(state())
  }
  assert.deepEqual(seen, ['failing', 'failing', 'ok'])
  assert.deepEqual(
    waits.map(({ time }) => time / 3600000),
    [24, 1, 1, 24]
  )
  assert.deepEqual(lines, ['No email can be sent. Brevo: 401 unauthorized Key not found'], 'said once')
  stop()
  assert.equal(createMailer({ SMTP_URL: 'smtp://x', MAIL_FROM: 'a@b.test' }, { smtp: {} }).check, false)
})

test('what goes wrong is told without the key or an address', async () => {
  const message = `Unrecognised IP address 203.0.113.9 for ${key}, sending to Mira <mira@example.test>`
  const { send } = pretend(said(401, { code: 'unauthorized', message }))
  await assert.rejects(send(mail), (error) => {
    assert.match(error.message, /203\.0\.113\.9 for \(key\), sending to Mira <\(address\)>/)
    return !(error.message + error.stack).includes(key) && !error.stack.includes('mira@')
  })
})

test('settings that are not finished send nothing and say why', () => {
  const smtp = { sendMail: async () => {} }
  const works = (env) => !!createMailer(env, { smtp }).send
  assert.deepEqual(createMailer({}), { warning: '' })
  const local = { SMTP_URL: 'smtp://127.0.0.1:1025', MAIL_FROM: 'A <a@example.test>' }
  assert.ok(works(local))
  assert.ok(works({ ...local, EMAIL_PROVIDER: 'smtp', MAIL_FROM: 'a@example.test' }))
  assert.ok(works(host))
  for (const [env, expected] of [
    [{ ...host, NODE_ENV: '' }, /only a server on a host/],
    [{ ...host, NODE_ENV: 'development' }, /only a server on a host/],
    [{ ...host, EMAIL_API_KEY: '' }, /EMAIL_API_KEY is empty/],
    [{ EMAIL_API_KEY: key }, /EMAIL_PROVIDER is empty/],
    [{ ...host, EMAIL_PROVIDER: 'other' }, /can only be/],
    [{ ...host, EMAIL_PROVIDER: 'smtp' }, /SMTP_URL is empty/],
    [{ ...host, MAIL_FROM: '' }, /MAIL_FROM has to look like/],
    [{ ...host, MAIL_FROM: 'MoneyManager' }, /MAIL_FROM has to look like/],
    [{ ...host, MAIL_FROM: 'a@example.test, b@example.test' }, /MAIL_FROM has to look like/],
  ]) {
    const { send, warning } = createMailer(env, { smtp })
    assert.equal(send, undefined)
    assert.match(warning, expected)
    assert.ok(!warning.includes(key))
    assert.equal(createMessages(env, { smtp }).codes, undefined)
  }
})

test('emails and the accounts they belong to', async (t) => {
  const { store, config, owner, close } = await startTest({ codesPerAddress: 1000, linksPerHour: 1000 })
  t.after(close)
  const inbox = []
  const smtp = { sendMail: async (email) => void inbox.push(email) }
  const local = { SMTP_URL: 'smtp://127.0.0.1:1025', MAIL_FROM: 'MoneyManager <no-reply@example.test>' }
  Object.assign(config, createMessages(local, { smtp, store }))
  const { email, password } = owner
  const phone = createClient(config)
  await phone('auth/sessions', { email, password }, { status: 201 })
  const verified = async () => (await phone('me')).data.verified
  const start = () => store.codes.deleteMany({})
  /** The email that arrives. A busy computer needs its time, but whether none comes is clear after half a second. */
  const forgot = async (address = email, comes = true) => {
    const before = inbox.length
    const { data } = await createClient(config)('auth/recovery', { email: address }, { status: 202 })
    assert.deepEqual(data, { by: 'email', wait: 60 })
    for (let i = 0; i < (comes ? 400 : 20) && inbox.length === before; i++)
      await new Promise((done) => setTimeout(done, 25))
    return inbox[before]
  }
  const link = async (address = email, currentPassword = password) => {
    await phone('me/email-verifications', { email: address, currentPassword })
    return /\/account\/verify#(\S{43})\n/.exec(inbox.at(-1).text)[1]
  }

  await t.test('an address that nobody confirmed gets no code, and the answer does not say so', async () => {
    assert.equal(await verified(), false)
    assert.equal(await forgot(email, false), undefined)
    assert.equal(await forgot('nobody@example.test', false), undefined)
    assert.equal(await store.codes.countDocuments(), 0)
  })

  await t.test('confirming the address of the account signs nobody out', async () => {
    await phone('me/email-verifications', { email, currentPassword: 'not-the-one' }, { status: 403 })
    const token = await link()
    const { to, subject, text, html } = inbox.at(-1)
    assert.deepEqual([to, subject, html], [email, 'Confirm your email for MoneyManager', undefined])
    assert.match(text, /within 20 minutes/)
    const stranger = createClient(config)
    await stranger('auth/email/confirm', { token })
    await stranger('auth/email/confirm', { token }, { status: 422 })
    assert.equal(await verified(), true)
    await phone('ledger', {}, { status: 201 })
  })

  await t.test('then a code opens the way back in', async () => {
    const { to, subject, text, from, html } = await forgot()
    assert.deepEqual([to, subject, html], [email, 'Your MoneyManager code', undefined])
    assert.equal(from, local.MAIL_FROM)
    const [, code] = /^ {4}(\d{6})$/m.exec(text)
    assert.ok(!subject.includes(code))
    assert.doesNotMatch(text, /https?:/, 'nobody should get used to links next to a code')
    const next = 'Remembered-' + randomUUID()
    const { token } = (await createClient(config)('auth/recovery/check', { email, code })).data
    await createClient(config)('auth/recovery/complete', { token, password: next })
    await phone('me', null, { status: 401 })
    await phone('auth/sessions', { email, password }, { status: 401 })
    await phone('auth/sessions', { email, password: next }, { status: 201 })
    owner.password = next
  })

  await t.test('a new address signs out everywhere, and is confirmed by its link', async () => {
    const token = await link('new@example.test', owner.password)
    await createClient(config)('auth/email/confirm', { token })
    await phone('me', null, { status: 401 })
    await phone('auth/sessions', { email: 'new@example.test', password: owner.password }, { status: 201 })
    assert.equal(await verified(), true)
    await start()
    assert.equal(await forgot(email, false), undefined, 'the old address is out')
    assert.equal((await forgot('new@example.test')).to, 'new@example.test')
  })

  await t.test('an email that cannot be sent is never told to whoever asked for a code', async () => {
    const { codes } = config
    const lines = []
    const { error } = console
    console.error = (...line) => lines.push(line.join(' '))
    config.codes = { ...codes, send: () => Promise.reject(Error('Brevo: 401 unauthorized')) }
    try {
      await start()
      assert.equal(await forgot('new@example.test', false), undefined)
    } finally {
      console.error = error
      config.codes = codes
    }
    assert.deepEqual(lines, ['Code not sent. Brevo: 401 unauthorized'])
  })

  await t.test('a link that cannot be sent says so, and the log says why', async () => {
    const { deliver } = config
    const lines = []
    const { error } = console
    console.error = (...line) => lines.push(line.join(' '))
    config.deliver = () => Promise.reject(Error('Brevo: 400 account_under_validation'))
    try {
      await phone('auth/sessions', { email: 'new@example.test', password: owner.password }, { status: 201 })
      const body = { email: 'new@example.test', currentPassword: owner.password }
      const answer = await phone('me/email-verifications', body, { status: 503 })
      assert.equal(answer.error.code, 'MAIL_FAILED')
      assert.equal(await store.tokens.countDocuments({ purpose: 'verify' }), 0)
    } finally {
      console.error = error
      config.deliver = deliver
    }
    assert.deepEqual(lines, ['Link not sent. Brevo: 400 account_under_validation'])
  })

  await t.test('a day has room for a certain number of emails, and codes come first', async () => {
    let now = Date.now()
    const sent = []
    const server = { sendMail: async ({ subject }) => void sent.push(subject) }
    const { send } = createMailer(local, { smtp: server, store, now: () => now })
    await store.emailbudget.deleteMany({})
    const others = limits.perDay - limits.keptForCodes
    const wave = (count, kind) =>
      Promise.allSettled(Array.from({ length: count }, () => send({ ...mail, kind, subject: kind })))
    const wentOut = (results) => results.filter(({ status }) => status === 'fulfilled').length
    // Many at once, so that two of them cannot take the last place.
    assert.equal(wentOut(await wave(others + 25, 'link')), others)
    assert.equal(wentOut(await wave(limits.keptForCodes + 10, 'code')), limits.keptForCodes)
    assert.equal(sent.length, limits.perDay)
    await assert.rejects(send(mail), /used up/)
    const [kept] = await store.emailbudget.find().lean()
    assert.deepEqual(Object.keys(kept), ['_id', 'sent'])
    assert.ok(!JSON.stringify(kept).includes('@'))
    // The next day there is room again, and the old ones are forgotten.
    now += 86400000 + 1000
    await send({ ...mail, kind: 'link' })
    assert.equal((await store.emailbudget.findOne().lean()).sent.length, 1)
  })

  await t.test('nobody can flood an address with links', async () => {
    config.linksPerHour = 2
    await phone('auth/sessions', { email: 'new@example.test', password: owner.password }, { status: 201 })
    const ask = (status) =>
      phone(
        'me/email-verifications',
        { email: 'x@example.test', currentPassword: owner.password },
        { status }
      )
    const answers = []
    for (let i = 0; i < 3; i++) answers.push((await ask([200, 429])).error?.code)
    assert.equal(answers.at(-1), 'RATE_LIMIT')
  })
})
