// What must never work, tried on every request of the API. The list comes from the contract, so that a request that is
// added later is tried too.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { startTest, createClient, join } = require('../db/testStore')
const { digest } = require('../middlewares/access')
const { checkAnswer, requests } = require('../routes/contract')
const { sample } = require('../../../Frontend/tests/fixtures/ledger.js')

const nobodysId = 'a'.repeat(24)
/** The address of a request, with `ids` for its parameters. */
const addressOf = ({ path }, ids = {}) => path.replace(/:(\w+)/g, (_, name) => ids[name] ?? nobodysId)
const isChange = ({ method }) => method !== 'get'
const locked = requests.filter(({ free }) => !free)

/** Every request seems to come from somewhere else. From one address, so many would be stopped. */
let asked = 0
const somewhere = () => ['10', asked >> 16, (asked >> 8) & 255, asked++ & 255].join('.')
/** One request with exactly these headers. Every answer has to be one that was promised. */
const caller = (config) => async (request, headers, ids, body) => {
  const path = addressOf(request, ids)
  const response = await fetch(config.origin + '/api/v1' + path, {
    method: request.method.toUpperCase(),
    headers: {
      'X-Forwarded-For': somewhere(),
      ...(isChange(request) ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    body: isChange(request) ? JSON.stringify(body ?? {}) : undefined,
  })
  const answer = await response.json()
  checkAnswer(request.method, path, response.status, answer)
  return { status: response.status, code: answer.error?.code, answer, headers: response.headers }
}
const native = (token) => ({ 'X-Client': 'native', ...(token ? { Authorization: 'Bearer ' + token } : {}) })
const named = (name) => requests.find((request) => request.name === name)

/** What each request says to someone, by its name. */
async function askEverything(list, ask) {
  const found = {}
  for (const request of list) found[request.name] = await ask(request)
  return found
}
function everyone(found, status, code) {
  for (const [name, answer] of Object.entries(found))
    assert.deepEqual([name, answer.status, answer.code], [name, status, code])
}

// Once as it was, and once with a code by email for everybody. Nothing may open that was closed before.
for (const withCodes of [false, true])
  test('who may ask what' + (withCodes ? ', with codes at sign-in' : ''), async (t) =>
    whoMayAsk(t, withCodes)
  )

async function whoMayAsk(t, withCodes) {
  const { config, owner, boss: chief, store, messages, close } = await startTest({ questionsPerMinute: 1000 })
  t.after(close)
  const ask = caller(config)
  const signIn = async ({ email, password }, headers = native()) => {
    const device = headers['X-Client'] ? { device: { name: 'Phone' } } : {}
    const given = await ask(named('post /auth/sessions'), headers, {}, { email, password, ...device })
    if (!config.needsCode) {
      assert.equal(given.status, 201)
      return given
    }
    assert.deepEqual([given.status, given.headers.getSetCookie()], [202, []])
    const { ticket } = given.answer.data
    const code = messages.findLast(({ to }) => to === email).code
    const done = await ask(named('post /auth/sessions/code'), headers, {}, { ticket, code, ...device })
    assert.equal(done.status, 201)
    return done
  }
  const boss = createClient(config)
  await boss('auth/sessions', { email: chief.email, password: chief.password }, { status: 201 })
  const people = {}
  for (const name of ['member', 'other', 'victim']) {
    const details = { name, email: name + '@example.test', password: 'Test-' + randomUUID() }
    const client = createClient(config)
    const { id } = await join(boss, client, details)
    people[name] = { ...details, id, client, token: (await signIn(details)).answer.data.token }
  }
  if (withCodes) config.needsCode = () => true
  /** A browser that is signed in, with everything it would send by itself. */
  async function browser(person) {
    const cookies = {}
    const keep = ({ headers }) => {
      for (const cookie of headers.getSetCookie()) {
        const [name, value] = cookie.split(';')[0].split('=')
        cookies[name] = value
      }
    }
    const first = await ask(named('get /auth/csrf'), {})
    keep(first)
    const sent = () => ({
      Cookie: Object.entries(cookies)
        .map((pair) => pair.join('='))
        .join('; '),
      Origin: config.origin,
      'X-CSRF-Token': first.answer.data.csrf,
    })
    const signedIn = await signIn(person, sent())
    keep(signedIn)
    return { cookies, sent, signedIn }
  }

  await t.test('without signing in, nothing opens', async () => {
    assert.ok(locked.length > 65)
    everyone(await askEverything(locked, (x) => ask(x, native())), 401, 'AUTH_REQUIRED')
    everyone(await askEverything(locked, (x) => ask(x, native('x'.repeat(43)))), 401, 'AUTH_REQUIRED')
    everyone(
      await askEverything(
        locked.filter((x) => !isChange(x)),
        (x) => ask(x, { Cookie: 'mm_sid=' + 'x'.repeat(43) })
      ),
      401,
      'AUTH_REQUIRED'
    )
  })

  await t.test('another website cannot use a browser that is signed in here', async () => {
    const { sent } = await browser(people.member)
    const changes = locked.filter(isChange)
    const before = await everythingOf(store)
    for (const forged of [
      { Origin: 'https://evil.test' },
      { Origin: 'null' },
      { Origin: config.origin.replace('http:', 'https:') },
      { Origin: config.origin + '.evil.test' },
      { 'X-CSRF-Token': undefined },
      { 'X-CSRF-Token': 'x'.repeat(43) },
      { Origin: undefined },
      { Origin: undefined, 'X-CSRF-Token': undefined, 'X-Client': 'native' },
    ]) {
      const headers = Object.entries({ ...sent(), ...forged }).filter(([, value]) => value !== undefined)
      everyone(await askEverything(changes, (x) => ask(x, Object.fromEntries(headers))), 403, 'CSRF')
    }
    assert.equal(await everythingOf(store), before)
    // The same browser without the tricks.
    assert.equal((await ask(named('patch /me/preferences'), sent(), {}, { showDay: true })).status, 200)
  })

  await t.test('a session works only for whom, where and as long as it was made', async () => {
    const works = async (headers) => (await ask(named('get /bootstrap'), headers)).status === 200
    const { cookies } = await browser(people.member)
    const { token } = (await signIn(people.member)).answer.data
    assert.ok(await works(native(token)))
    // The key of a phone is no cookie, and the other way round.
    assert.ok(!(await works({ Cookie: 'mm_sid=' + token })))
    assert.ok(!(await works(native(cookies['mm_sid_' + people.member.id]))))
    assert.ok(!(await works({ ...native(token), 'X-Account': people.victim.id })))
    const session = { _id: digest(token) }
    const change = async (set, back) => {
      await store.sessions.updateOne(session, { $set: set })
      assert.ok(!(await works(native(token))), Object.keys(set)[0])
      await store.sessions.updateOne(session, { $set: back })
      assert.ok(await works(native(token)))
    }
    const { created, expires, epoch } = await store.sessions.findOne(session).lean()
    await change({ expires: new Date(Date.now() - 1000) }, { expires })
    await change({ created: new Date(Date.now() - 181 * 86400000) }, { created })
    await change({ epoch: epoch + 1 }, { epoch })
    const person = { _id: people.member.id }
    for (const [set, back] of [
      [{ $set: { on: false } }, { $set: { on: true } }],
      [{ $set: { removed: new Date() } }, { $unset: { removed: 1 } }],
    ]) {
      await store.users.updateOne(person, set)
      assert.ok(!(await works(native(token))))
      await store.users.updateOne(person, back)
      assert.ok(await works(native(token)))
    }
    // The secret itself is nowhere in the database.
    assert.ok(!(await everythingOf(store)).includes(token))
  })

  await t.test('a browser gets a new key each time, which no script can read', async () => {
    const planted = 'x'.repeat(43)
    const { cookies, signedIn } = await browser(people.member)
    const name = 'mm_sid_' + people.member.id
    const again = await signIn(people.member, {
      Cookie: `${name}=${planted}; mm_csrf=${cookies.mm_csrf}`,
      Origin: config.origin,
      'X-CSRF-Token': cookies.mm_csrf,
    })
    const [cookie] = again.headers.getSetCookie()
    assert.ok(cookie.startsWith(name + '='))
    assert.match(cookie, /=[\w-]{43}; /)
    assert.ok(!cookie.includes(planted) && !cookie.includes(cookies[name]))
    for (const rule of [/; HttpOnly/, /; SameSite=Strict/, /; Path=\//]) assert.match(cookie, rule)
    // Only a phone, which has no cookies, is told its key.
    assert.equal(signedIn.answer.data.token, undefined)
  })

  await t.test('one browser holds several accounts, and never mixes them up', async () => {
    const first = await browser(people.member)
    const as = (person, jar) => ({
      ...first.sent(),
      Cookie: Object.entries(jar)
        .map((pair) => pair.join('='))
        .join('; '),
      ...(person ? { 'X-Account': person.id } : {}),
    })
    const keep = ({ headers }) =>
      Object.fromEntries(headers.getSetCookie().map((line) => line.split(';')[0].split('=')))
    const jar = { ...first.cookies, ...keep(await signIn(people.other, as(null, first.cookies))) }
    const who = async (person, cookies = jar) => {
      const { status, answer } = await ask(named('get /auth/session'), as(person, cookies))
      return status === 200 ? answer.data.me.id : status
    }
    const [one, two, nobody] = [people.member, people.other, people.victim]
    assert.deepEqual([await who(one), await who(two)], [one.id, two.id])
    // Somebody who never signed in here, and a page that does not say whom it is for.
    assert.deepEqual([await who(nobody), await who(null)], [401, 401])
    // The key of one of them opens nothing under the name of another.
    const swapped = { ...jar, ['mm_sid_' + two.id]: jar['mm_sid_' + one.id] }
    assert.equal(await who(two, swapped), 401)
    assert.equal(await who({ id: 'x=1; mm_sid_' + one.id }), 401)
    // From before there were several. It counts for the one it was made for, beside the new ones.
    const { ['mm_sid_' + one.id]: old, ...rest } = jar
    const mixed = { ...rest, mm_sid: old }
    assert.deepEqual(
      [await who(one, mixed), await who(two, mixed), await who(null, mixed)],
      [one.id, two.id, 401]
    )
    assert.equal(await who(null, { mm_sid: old }), one.id)
    // Signing out of one leaves the other alone.
    const out = await ask(named('delete /auth/session'), as(two, mixed))
    assert.deepEqual(Object.keys(keep(out)), ['mm_sid_' + two.id])
    assert.deepEqual([await who(two, mixed), await who(one, mixed)], [401, one.id])
    const last = await ask(named('delete /auth/session'), as(one, mixed))
    assert.deepEqual(Object.keys(keep(last)).sort(), ['mm_sid', 'mm_sid_' + one.id])
  })

  await t.test('nobody else can do anything the super admin can', async () => {
    const forSuper = requests.filter(({ path }) => path.startsWith('/admin'))
    assert.ok(forSuper.length >= 18)
    const before = await everythingOf(store)
    everyone(
      await askEverything(forSuper, (x) =>
        ask(x, { ...native(people.member.token), 'If-Match': '"1"' }, { id: people.victim.id })
      ),
      403,
      'ADMIN_ONLY'
    )
    assert.equal(await everythingOf(store), before)
  })

  await t.test('a password that somebody else chose opens one thing only', async () => {
    const { data } = await boss('admin/people', { name: 'New', email: 'new@example.test' }, { status: 201 })
    const { token } = (await signIn({ email: 'new@example.test', password: data.password })).answer.data
    const open = ['get /auth/session', 'delete /auth/session', 'put /me/first-password']
    const rest = locked.filter(({ name }) => !open.includes(name))
    everyone(await askEverything(rest, (x) => ask(x, native(token))), 403, 'NEW_PASSWORD')
  })

  await t.test(
    'nobody reaches the records of somebody else, whatever they put into the address',
    async () => {
      const { victim, member } = people
      const own = victim.client
      await own('ledger', {}, { status: 201 })
      const staged = await own('imports/validate', { ledger: sample() })
      await own('imports/' + staged.data.importId + '/commit', { confirmed: true }, { status: 201 })
      await own('categories', { id: 'secretcat', name: 'Secret', level: 1 })
      const spend = { type: 'expense', amount: 4200, date: '2026-12-27', time: '10:00', cat: 'secretcat' }
      const operation = randomUUID()
      await own('bills', { ...bill, id: 'secretbill' })
      await own('goals', { ...goal, id: 'secretgoal' })
      await own('hints', { id: 'secrethint', words: 'secret words', cat: 'secretcat' })
      await own('assistant/dismissals/secret', {}, { method: 'PUT' })
      const question = async (text) =>
        (await own('assistant/turns', { key: randomUUID(), question: text })).data
      const { turn, conversation } = await question('How much did I spend this month?')
      const { proposal } = (await question('Lunch 120 today')).turn.answer
      await own('entries', { ...spend, id: 'secretentry' }, { key: operation })
      const again = await own('imports/validate', { ledger: sample() })
      const theirs = { operation, importId: again.data.importId, original: bill.start, key: 'secret' }
      const idIn = {
        entries: 'secretentry',
        categories: 'secretcat',
        bills: 'secretbill',
        goals: 'secretgoal',
        hints: 'secrethint',
        turns: turn.id,
        conversations: conversation.id,
        proposals: proposal.id,
      }
      // Someone else, with a ledger of their own and the ids of the first one.
      const { client, token } = member
      await client('ledger', {}, { status: 201 })
      const details = {
        'patch /entries/:id': { amount: 1 },
        'patch /categories/:id': { name: 'Stolen' },
        'patch /bills/:id/occurrences/:original': { skip: true },
        'post /bills/:id/revisions': { details: bill },
        'post /bills/:id/resume': { start: '2027-01-01' },
        'post /bills/:id/payments': { original: bill.start, amount: 1, date: '2026-12-27' },
        'patch /goals/:id': { add: 1 },
        'post /imports/:importId/commit': { confirmed: true },
        'put /assistant/turns/:id/feedback': { useful: false },
        'patch /assistant/conversations/:id': { title: 'Stolen' },
        'post /assistant/proposals/:id/confirm': { entries: [spend] },
      }
      // These only have a day or a word in the address, and it means the day or the word of whoever asks.
      const personal = [
        'put /reviews/:date',
        'put /assistant/dismissals/:key',
        'delete /assistant/dismissals/:key',
      ]
      const withIds = requests.filter(
        ({ name, params, path }) => params.length && !path.startsWith('/admin') && !personal.includes(name)
      )
      assert.ok(withIds.length >= 19)
      const before = await everythingOf(store, victim.id)
      for (const kept of ['secretentry', 'Secret', 'secret words']) assert.ok(before.includes(kept))
      for (const request of withIds) {
        const kind = Object.keys(idIn).find((name) => request.path.includes(`/${name}/:id`))
        const { revision } = await store.ledgers.findOne({ owner: member.id, state: 'active' }).lean()
        const headers = {
          ...native(token),
          'If-Match': `"${revision}"`,
          'Idempotency-Key': randomUUID(),
        }
        const { status, answer } = await ask(
          request,
          headers,
          { ...theirs, id: idIn[kind] },
          details[request.name]
        )
        assert.ok([404, 409].includes(status), `${request.name} ${status} ${JSON.stringify(answer)}`)
        assert.doesNotMatch(JSON.stringify(answer), /secret/i, request.name)
      }
      // Neither by naming them in the details of a request.
      for (const [path, body] of [
        ['entries', { ...spend }],
        ['entries', { ...spend, cat: 'food', bill: { id: 'secretbill' } }],
        ['entries', { type: 'repay', amount: 1, date: '2026-12-27', time: '10:00', loan: 'secretentry' }],
        ['hints', { words: 'some words', cat: 'secretcat' }],
        ['bills', { ...bill, cat: 'secretcat' }],
      ])
        await client(path, body, { status: [404, 409, 422] })
      const followUp = { key: randomUUID(), question: 'And before?', conversation: conversation.id }
      await client('assistant/turns', followUp, { status: 404 })
      assert.equal(await everythingOf(store, victim.id), before)
    }
  )

  await t.test('nobody can give themselves more than a request is for', async () => {
    const { client, id } = people.member
    const before = await store.users.findById(id).select('+password').lean()
    for (const extra of [
      { role: 'Super admin' },
      { on: true },
      { epoch: 0 },
      { temporary: false },
      { password: 'x'.repeat(10) },
      { email: owner.email },
      { verified: true },
      { _id: people.victim.id },
      { 'prefs.chart': 'Pace' },
      { $set: { role: 'Super admin' } },
    ])
      await client('me', { name: 'Me', ...extra }, { method: 'PATCH', version: before.revision, status: 422 })
    assert.deepEqual(await store.users.findById(id).select('+password').lean(), before)
    const income = { type: 'income', amount: 5, date: '2026-12-27', time: '09:00' }
    for (const extra of [{ ledger: nobodysId }, { owner: people.victim.id }, { rev: 1 }, { _id: nobodysId }])
      await client('entries', { ...income, ...extra }, { status: 422 })
  })

  await t.test('signing in says nothing about who has an account', async () => {
    await store.users.updateOne({ _id: people.other.id }, { $set: { on: false } })
    const wrong = async (email, password) => {
      const { status, answer } = await ask(named('post /auth/sessions'), native(), {}, { email, password })
      const { requestId: _, ...error } = answer.error
      return { status, ...error }
    }
    const first = await wrong('nobody@example.test', 'not-the-password')
    assert.equal(first.status, 401)
    assert.deepEqual(await wrong(owner.email, 'not-the-password'), first)
    // Switched off, although the password is right.
    assert.deepEqual(await wrong(people.other.email, people.other.password), first)
  })

  await t.test('every answer keeps itself out of caches, frames and other websites', async () => {
    for (const [request, headers] of [
      [named('get /me'), native(people.victim.token)],
      [named('get /me'), native()],
      [named('get /health/live'), { Origin: 'https://evil.test' }],
    ]) {
      const { headers: given } = await ask(request, headers)
      assert.equal(given.get('cache-control'), 'no-store')
      assert.equal(given.get('x-content-type-options'), 'nosniff')
      assert.equal(given.get('x-frame-options'), 'DENY')
      assert.match(given.get('content-security-policy'), /default-src 'none'.*frame-ancestors 'none'/)
      for (const name of ['access-control-allow-origin', 'x-powered-by', 'server'])
        assert.equal(given.get(name), null)
    }
    const preflight = await fetch(config.origin + '/api/v1/me', {
      method: 'OPTIONS',
      headers: { Origin: 'https://evil.test', 'Access-Control-Request-Method': 'GET' },
    })
    assert.deepEqual([preflight.status, preflight.headers.get('access-control-allow-origin')], [403, null])
  })
}

const bill = {
  ...{ name: 'Rent', template: 0, start: '2026-12-29', interval: 1, variable: false, amount: 950000 },
  ...{ level: 0, lead: 3 },
}
const goal = { name: 'Laptop', target: 8000000, monthly: 500000 }

/** The whole database, or everything of one person, as one text to compare. */
async function everythingOf(store, owner) {
  const ledgers = owner && (await store.ledgers.find({ owner }).lean()).map(({ _id }) => _id)
  const list = []
  for (const model of Object.values(store.db.models)) {
    const mine = owner && {
      $or: [{ ledger: { $in: ledgers } }, { owner }, { user: owner }, { _id: owner }].map((filter) =>
        model.base.trusted(filter)
      ),
    }
    const found = await model
      .find(mine ?? {})
      .select(model.schema.path('password') ? '+password' : '')
      .sort({ _id: 1 })
      .lean()
    list.push([model.modelName, found])
  }
  return JSON.stringify(list, (_, value) => (typeof value === 'bigint' ? String(value) : value))
}
