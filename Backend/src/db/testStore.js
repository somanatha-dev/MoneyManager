require('../ai/guard')
const { connect } = require('./index')
const { testAddress } = require('./address')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { createApp } = require('../app')
const { checkAnswer } = require('../routes/contract')
const { hash, makeSuperAdmin, newAccount } = require('../services/identity')
const { createGroq } = require('../ai/groq')
const fake = require('../ai/fake')
const { follow } = require('../../../Frontend/src/domain/sync.js')

/** Who can sign in from the start: somebody with money of their own, and the super admin, who has none. */
const owner = {
  email: 'owner@example.test',
  name: 'Test owner',
  phone: '9000000001',
  // A different one in every run.
  password: 'Test-' + randomUUID(),
}
const boss = {
  email: 'boss@example.test',
  name: 'Test boss',
  phone: '9000000002',
  password: 'Test-' + randomUUID(),
}
/** An account that is in use already, without the first sign-in that a new person has to go through. */
async function addAccount(store, { password, ...details }) {
  const known = { role: 'Member', invited: false, temporary: false, password: await hash(password) }
  const [{ _id }] = await store.users.create([newAccount({ ...details, ...known })])
  return String(_id)
}

/**
 * A private set of collections and a server for them. `who` and `chief` say more about the owner and the super admin. With
 * `answers`, a pretend Groq gives those. Nothing is ever sent:
 * emails and codes end up in `messages`.
 */
async function startTest({ answers, env = {}, who = {}, chief = {}, ...extra } = {}) {
  const prefix = 'test_' + randomUUID().replaceAll('-', '') + '_'
  const store = await connect(testAddress(), { prefix })
  const messages = []
  const config = {
    origin: 'http://127.0.0.1',
    now: () => Date.parse('2026-12-27T16:00:00Z'),
    deliver: async (to, link) => messages.push({ to, link }),
    codes: { by: 'mobile', send: async (to, code) => messages.push({ to, code }) },
    // Nobody needs one, unless a test sets `needsCode`.
    signInCode: async (to, code, where) => messages.push({ to, code, where }),
    leavingCode: async (to, code, where) => messages.push({ to, code, where, leaving: true }),
    goodbye: async (to, day) => messages.push({ to, day }),
    addressNotice: async (to, moving) => messages.push({ to, moving }),
    ...extra,
  }
  const groq = answers && fake.fakeGroq(answers)
  if (groq) config.ai = createGroq({ env: { ...fake.env, ...env }, store, transport: groq.transport })
  const server = createApp(store, config).listen(0, '127.0.0.1')
  // As long as the real one, see server.js. Otherwise a test sometimes uses a connection that has just been closed.
  server.keepAliveTimeout = 65000
  await require('node:events').once(server, 'listening')
  config.origin += ':' + server.address().port
  const people = { owner: { ...owner, ...who }, boss: { ...boss, ...chief } }
  try {
    await makeSuperAdmin(store, people.boss)
    people.owner.id = await addAccount(store, people.owner)
  } catch (error) {
    await close()
    throw error
  }
  async function close() {
    await new Promise((resolve) => {
      server.close(resolve)
      // A browser that a failed check has left open would keep this waiting for ever.
      server.closeAllConnections()
    })
    if (store.db.name !== 'money_test' || !/^test_[0-9a-f]{32}_$/.test(prefix))
      throw Error('Unexpected database')
    for (const m of Object.values(store.db.models)) {
      if (!m.collection.name.startsWith(prefix)) throw Error('Wrong collection')
      await m.collection.drop()
    }
    await store.db.close()
  }
  return { store, ...people, config, messages, groq, close }
}
/**
 * An app in a test. It follows every answer the way the real ones do, and checks that nothing is missed and that the
 * answer is exactly what openapi.json promises.
 */
function createClient(config, { app } = {}) {
  let auth,
    mark,
    rev = 0
  async function request(path, body, options = {}) {
    const { method = body ? 'POST' : 'GET', status = 200, key = randomUUID(), version = rev } = options
    const held = mark
    const response = await fetch(config.origin + '/api/v1/' + path, {
      method,
      headers: {
        'X-Client': 'native',
        ...(app ? { 'X-App': app } : {}),
        'If-Match': '"' + version + '"',
        'Idempotency-Key': key,
        'Content-Type': 'application/json',
        ...(auth ? { Authorization: 'Bearer ' + auth } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    })
    const value = await response.json()
    checkAnswer(method, '/' + path, response.status, value)
    assert.ok(
      [].concat(status).includes(response.status),
      path + ' ' + response.status + ' ' + JSON.stringify(value.error)
    )
    if (value.data?.token) auth = value.data.token
    if (!value.meta?.mark) return value
    // Every answer is followed the way the apps do it, and must lead to exactly what is stored.
    rev = value.meta.revision
    mark = value.meta.mark
    if (value.data.ledger || !held || !value.meta.replayed) request.db = follow(request.db, value.data)
    if (method !== 'GET') assert.deepEqual(request.db, (await stored()).data.ledger, path)
    return value
  }
  const get = async (path) =>
    (
      await fetch(config.origin + '/api/v1/' + path, {
        headers: { 'X-Client': 'native', Authorization: 'Bearer ' + auth },
      })
    ).json()
  const stored = () => get('ledger/changes?since=')
  /** Catches up from the last answer, like an app that was in the background. */
  request.sync = () => request('ledger/changes?since=' + mark)
  request.mark = () => mark
  /** For a request that a test makes by itself. */
  request.headers = () => ({ 'X-Client': 'native', Authorization: 'Bearer ' + auth })
  return request
}
/** The super admin creates an account, and its owner signs in for the first time like a new person would. */
async function join(boss, person, { password, ...details }) {
  const { data } = await boss('admin/people', details, { status: 201 })
  await person('auth/sessions', { email: details.email, password: data.password }, { status: 201 })
  await person('me/first-password', { password }, { method: 'PUT' })
  return data.person
}
module.exports = { addAccount, createClient, join, startTest }
