const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { once } = require('node:events')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { createApp } = require('../app')
const { startTest, createClient, join } = require('../db/testStore')
const { summary, outstanding, periods } = require('../../../Frontend/src/domain/model.js')
const { unpaid } = require('../../../Frontend/src/domain/bills.js')
const { allowance } = require('../../../Frontend/src/domain/allowance.js')
const { spendingGroups } = require('../../../Frontend/src/domain/chartData.js')
const { demoBills, sample } = require('../../../Frontend/tests/fixtures/ledger.js')
const today = '2026-12-27'
const month = (db) => summary(db, '2026-12-01', today)
test('connected API in isolated replica set', async (t) => {
  const { config, owner, boss, messages, store, close } = await startTest()
  t.after(close)
  const { email, password } = owner
  const client = () => createClient(config)
  const a = client(),
    b = client(),
    control = client()
  await t.test('authentication and origin checks', async () => {
    await a('ledger/changes', null, { status: 401 })
    await a('auth/sessions', { email, password: 'not-the-password' }, { status: 401 })
    // There is no other way in than signing in.
    for (const old of ['setup', 'invitations/accept']) await a('auth/' + old, {}, { status: 401 })
    await a('auth/sessions', { email, password }, { status: 201 })
    const forged = await fetch(config.origin + '/api/v1/ledger', {
      method: 'POST',
      headers: { Origin: 'https://invalid.test', 'Content-Type': 'application/json' },
      body: '{}',
    })
    assert.equal(forged.status, 403)
  })
  await t.test('create, lost response replay, same-key conflicts and invalid inputs', async () => {
    await a('ledger', { opening: { start: '2026-11-01', opening: 0 } }, { status: 201 })
    const key = randomUUID(),
      body = { type: 'expense', amount: 950, cat: 'food', date: '2026-12-27', time: '11:00' }
    const first = await a('entries', body, { key })
    assert.equal(a.db.rows.length, 1)
    assert.equal(first.data.changes.rows.length, 1)
    assert.equal(first.data.ledger, undefined)
    assert.ok((await a('entries', body, { key, version: 1 })).meta.replayed)
    await a('entries', { ...body, amount: 951 }, { key, status: 409 })
    await a('entries', { ...body, amount: 1.5 }, { status: 422 })
    await a('entries', { ...body, owner: 'other' }, { status: 422 })
    await a('entries', { ...body, date: '2026-12-28' }, { status: 422 })
    await a('entries', body, { status: 409 })
    await a('operations/' + first.meta.operation + '/undo', {})
    assert.equal(a.db.rows.length, 0)
  })
  const fixture = { ...sample(), bills: demoBills() }
  const stage = async () => (await a('imports/validate', { ledger: fixture })).data.importId
  await t.test('reversible validated generation import, export and accounting parity', async () => {
    const result = await a('imports/' + (await stage()) + '/commit', { confirmed: true }, { status: 201 })
    const home = month(a.db)
    assert.deepEqual(
      [home.cash, home.expense, home.debt, home.everyday, allowance(a.db, today, true).daily],
      [2000000, 2100000, 100000, 1300000, 80000]
    )
    const period = periods('Month', today, [], today)
    const everyday = home.rows.filter((row) => !row.fixed)
    assert.equal(
      spendingGroups(period, 'Month', everyday, a.db.reviewed).reduce((v, g) => v + g.amount, 0),
      1300000
    )
    assert.equal((await a('backups/export')).ledger.rows.length, fixture.rows.length)
    await a('operations/' + result.meta.operation + '/undo', {})
    assert.equal(a.db.rows.length, 0)
    await a('imports/' + (await stage()) + '/commit', { confirmed: true }, { status: 201 })
  })
  await t.test('category management and a backup that comes back the same', async () => {
    const name = 'Extra category'
    await a('categories', { name, level: 0 })
    const category = a.db.cats.at(-1)
    await a('categories', { name: name.toLowerCase(), level: 1 }, { status: 409 })
    await a('categories/' + category.id, { archived: true }, { method: 'PATCH' })
    assert.equal(a.db.cats.at(-1).archived, true)
    const backup = (await a('backups/export')).ledger
    assert.deepEqual(backup, a.db)
    await a('imports/validate', { ...backup, version: 3 }, { status: 422 })
    const staged = await a('imports/validate', { ledger: backup })
    const apply = 'imports/' + staged.data.importId + '/commit'
    await a(apply, { confirmed: false }, { status: 422 })
    await a(apply, { confirmed: true }, { status: 201 })
    assert.deepEqual((await a('backups/export')).ledger, backup)
  })
  await t.test('bill payment, undo, link and reopen', async () => {
    const body = { original: '2027-01-05', amount: 134600, date: '2026-12-27', time: '16:00' }
    const paid = await a('bills/example1/payments', body)
    assert.equal(month(a.db).expense, 2234600)
    await a('bills/example1/payments', body, { status: 409 })
    await a('operations/' + paid.meta.operation + '/undo', {})
    const row = fixture.rows.find((x) => x.type === 'expense' && x.date === '2026-12-27')
    await a('bills/example1/payments', { original: body.original, existingEntryId: row.id })
    assert.equal(month(a.db).expense, 2100000)
    await a('entries/' + row.id, null, { method: 'DELETE' })
    assert.ok(unpaid(a.db, today).some((x) => x.original === body.original))
  })
  await t.test('review invalidation, salary and loan constraints', async () => {
    await a('reviews/2026-12-27', {}, { method: 'PUT' })
    const row = { date: '2026-12-27', time: '14:00', amount: 2500 }
    await a('entries', { ...row, type: 'salary' }, { status: 409 })
    await a(
      'entries',
      { ...row, type: 'repay', loan: fixture.rows.find((x) => x.type === 'borrow').id, amount: 900000 },
      { status: 409 }
    )
    assert.equal(a.db.reviewed[row.date], true)
    await a('entries', { ...row, type: 'expense', cat: 'food' })
    assert.equal(a.db.reviewed[row.date], undefined)
  })
  await t.test('multiple devices and access isolation', async () => {
    await control('auth/sessions', { email: boss.email, password: boss.password }, { status: 201 })
    const { id } = await join(control, b, { email: 'member@example.test', name: 'Other', password })
    await b('admin/people', null, { status: 403 })
    await b('ledger', {}, { status: 201 })
    await b('entries/' + fixture.rows[0].id, { amount: 1 }, { method: 'PATCH', status: 404 })
    await b('entries/' + fixture.rows[0].id, null, { method: 'DELETE', status: 404 })
    await b('bills/example0/pause', {}, { status: 404 })
    // A mark from someone else's ledger gives nothing of theirs.
    assert.deepEqual((await b('ledger/changes?since=' + a.mark())).data.ledger.rows, [])
    await b('imports/' + (await stage()) + '/commit', { confirmed: true }, { status: 409 })
    assert.deepEqual((await b('backups/export')).ledger.rows, [])
    assert.ok((await a('backups/export')).ledger.rows.length > 0)
    await b('me/email-verifications', { email: 'member@example.test', currentPassword: password })
    await b('auth/email/confirm', { token: messages[0].link.split('#')[1] })
    await b('auth/sessions', { email: 'member@example.test', password }, { status: 201 })
    const admin = 'admin/people/' + id
    const v = (await control(admin)).data.revision
    await control(admin + '/access', { on: false }, { method: 'PUT', version: v })
    await b('ledger/changes', null, { status: 401 })
    const second = client()
    await second('auth/sessions', { email, password }, { status: 201 })
    await second('ledger/changes')
    await a('reviews/2026-12-27', {}, { method: 'PUT' })
    await second('reviews/2026-12-26', {}, { method: 'PUT', status: 412 })
    await second.sync()
    assert.deepEqual(second.db, a.db)
    assert.deepEqual((await second.sync()).data, {})
  })
  await t.test('schedule lifecycle, correct overrides, variable refills and rollback', async () => {
    const id = 'bills/example0/'
    await a(id + 'occurrences/2026-12-29', { amount: 89900, due: '2026-12-30' }, { method: 'PATCH' })
    assert.equal(unpaid(a.db, today)[0].amount, 89900)
    const skip = await a(id + 'occurrences/2026-12-29', { skip: true }, { method: 'PATCH' })
    assert.equal(unpaid(a.db, today)[0].due, '2027-01-05')
    await a('operations/' + skip.meta.operation + '/undo', {})
    await a(id + 'pause', {})
    await a(id + 'resume', { start: '2026-12-31' })
    const resumed = a.db.bills.at(-1)
    assert.equal(resumed.group, 'example0')
    const items = unpaid(a.db, today).filter((x) => x.b.id === resumed.id)
    assert.deepEqual(
      items.map((x) => x.due),
      ['2026-12-31', '2027-01-31', '2027-02-28']
    )
    const setup = {
      name: 'New Wi-Fi',
      template: 1,
      start: '2027-01-31',
      amount: 99900,
      variable: false,
      interval: 2,
      lead: 0,
      level: 0,
    }
    await a('bills/' + resumed.id + '/revisions', {
      cutoff: '2027-01-31',
      details: setup,
    })
    assert.equal(a.db.bills.at(-1).group, 'example0')
    const rule = {
      ...setup,
      template: 2,
      interval: null,
      start: '',
      lead: null,
      name: 'Gas',
      variable: true,
      amount: null,
    }
    await a('bills', rule)
    const gas = a.db.bills.at(-1)
    const path = 'bills/' + gas.id + '/payments',
      body = { date: '2026-12-27', time: '15:36', amount: 76500, separate: true }
    await a(path, body)
    await a(path, body)
    const rows = a.db.rows.filter((x) => x.bill?.group === gas.id)
    assert.equal(rows.length, 2)
    assert.notEqual(rows[0].bill.key, rows[1].bill.key)
    await a('bills/' + gas.id + '/end', {})
    await a(path, body, { status: 409 })
  })
  await t.test('one winner on simultaneous writes, no lost update', async () => {
    const c = client()
    await c('auth/sessions', { email, password }, { status: 201 })
    const prev = (await c('ledger/changes')).meta.revision
    const d = client()
    await d('auth/sessions', { email, password }, { status: 201 })
    // Either of them can win, and each takes in the answer. So both know the ledger, as the apps do.
    await d('ledger/changes')
    const body = { type: 'income', note: 'Race', amount: 5757, date: '2026-12-27', time: '15:36' }
    const one = async (call) =>
      (await call('entries', body, { version: prev, status: [200, 412] })).error?.code || 'ok'
    assert.deepEqual((await Promise.all([one(c), one(d)])).sort(), ['STALE', 'ok'])
    await a.sync()
    assert.equal(a.db.rows.filter((x) => x.note === 'Race').length, 1)
  })
  await t.test('plan and preference changes, amount handling and repayment integrity', async () => {
    await a(
      'plan',
      {
        rate: { since: '2027-01', salary: 6100050, payday: 31 },
        plan: { since: '2027-01', budget: 0, fixed: 0 },
      },
      { method: 'PATCH' }
    )
    assert.equal(a.db.plans.find((x) => x.since === '2027-01').budget, 0)
    await a('settings/reminder', { enabled: false, reminder: '21:43' }, { method: 'PUT' })
    await a('me/preferences', { dayFirst: true }, { method: 'PATCH' })
    assert.equal((await a('bootstrap')).data.preferences.dayFirst, true)
    const loan = {
      date: '2026-12-26',
      time: '16:00',
      type: 'borrow',
      amount: 100000,
      note: 'Sample lender',
    }
    await a('entries', loan)
    const lid = a.db.rows.at(-1).id
    const payment = { date: '2026-12-27', time: '16:00', loan: lid, type: 'repay', amount: 50000 }
    await a('entries', payment)
    assert.equal(outstanding(a.db, { ...loan, id: lid }), 50000)
    await a('entries/' + lid, null, { method: 'DELETE', status: 409 })
    await a('entries/' + lid, { amount: 49000 }, { method: 'PATCH', status: 409 })
    await a('entries', { ...payment, time: '12:00', date: loan.date }, { status: 409 })
    await a('imports/validate', { ...sample(), opening: 0.01 }, { status: 422 })
    await a('me', { role: 'Admin' }, { method: 'PATCH', status: 422, version: 1 })
  })

  await t.test('rollback after an injected failure leaves no orphan or partial revision', async () => {
    const before = structuredClone(a.db)
    const { bulkWrite } = store.db
    // The entry and its new category are written, and then the connection fails.
    store.db.bulkWrite = async function (...given) {
      await bulkWrite.apply(this, given)
      throw Error('forced failure')
    }
    try {
      await a(
        'entries',
        {
          type: 'expense',
          cat: 'new',
          newCategory: { id: 'new', level: 1, name: 'New' },
          date: '2026-12-27',
          time: '12:55',
          amount: 950,
        },
        { status: 500 }
      )
    } finally {
      store.db.bulkWrite = bulkWrite
    }
    await a('ledger/changes?since=')
    assert.deepEqual(a.db, before)
  })
  await t.test('larger backup, reconnect and readiness during connection loss', async () => {
    const { connect } = require('../db')
    const { read } = require('../db/ledger')
    const { testAddress } = require('../db/address')
    const rows = Array.from({ length: 2000 }, (_, i) => ({
      id: 'large' + i,
      type: 'expense',
      date: '2026-12-26',
      time: '12:01',
      cat: 'food',
      level: 1,
      amount: i + 1,
      note: 'Fixture ' + i,
    }))
    const backup = { ...fixture, rows }
    const task = await a('imports/validate', { ledger: backup })
    const result = await a('imports/' + task.data.importId + '/commit', { confirmed: true }, { status: 201 })
    assert.equal(month(a.db).expense, 2001000)
    const owner = (await a('me')).data.id
    const prefix = store.users.collection.name.slice(0, -'users'.length)
    assert.match(prefix, /^test_[0-9a-f]{32}_$/)
    const second = await connect(testAddress(), { prefix })
    try {
      const state = await read(second, second.users.base.Types.ObjectId.createFromHexString(owner), today)
      assert.equal(state.meta.revision, result.meta.revision)
      assert.deepEqual(state.ledger, a.db)
    } finally {
      await second.db.close()
    }
    const server = createApp(second, config).listen(0, '127.0.0.1')
    await once(server, 'listening')
    try {
      const root = 'http://127.0.0.1:' + server.address().port + '/api/v1/health/'
      assert.equal((await fetch(root + 'live')).status, 200)
      assert.equal((await fetch(root + 'ready')).status, 503)
    } finally {
      await new Promise((resolve) => server.close(resolve))
    }
    await a('operations/' + result.meta.operation + '/undo', {})
  })
  await t.test('a phone behind a host that hands out cookies is still a phone', async () => {
    const cookie = '__cf_bm=abc; route=1'
    const send = (path, options) =>
      fetch(config.origin + '/api/v1/' + path, {
        ...options,
        headers: {
          'X-Client': 'native',
          Cookie: cookie,
          'Content-Type': 'application/json',
          ...options.headers,
        },
      })
    const signIn = await send('auth/sessions', { method: 'POST', body: JSON.stringify({ email, password }) })
    assert.equal(signIn.status, 201)
    const { token } = (await signIn.json()).data
    const Authorization = 'Bearer ' + token
    assert.equal((await send('bootstrap', { headers: { Authorization } })).status, 200)
    assert.equal((await send('auth/session', { method: 'DELETE', headers: { Authorization } })).status, 200)
    // A browser that is signed in here never counts as a phone, whatever it says.
    const browser = { Cookie: 'mm_csrf=x', Origin: '' }
    assert.equal((await send('auth/recovery', { method: 'POST', body: '{}', headers: browser })).status, 403)
  })
  await t.test('a large upload is only read from someone who is signed in', async () => {
    const send = (path, size) =>
      fetch(config.origin + '/api/v1/' + path, {
        method: 'POST',
        headers: { 'X-Client': 'native', 'Content-Type': 'application/json' },
        body: JSON.stringify({ ledger: 'x'.repeat(size) }),
      })
    assert.equal((await send('imports/validate', 3000000)).status, 401)
    assert.equal((await send('auth/sessions', 100000)).status, 413)
  })
  await t.test('a request that cannot be read is the mistake of whoever sent it', async () => {
    const send = async (body, headers) => {
      const response = await fetch(config.origin + '/api/v1/auth/sessions', {
        method: 'POST',
        headers: { 'X-Client': 'native', 'Content-Type': 'application/json', ...headers },
        body,
      })
      const { error } = await response.json()
      return [response.status, error.code, error.retryable]
    }
    const unreadable = [400, 'MALFORMED', false]
    assert.deepEqual(await send('{"email":'), unreadable)
    assert.deepEqual(await send('not compressed', { 'Content-Encoding': 'gzip' }), unreadable)
    const unknown = [415, 'MEDIA_TYPE', false]
    assert.deepEqual(await send('{}', { 'Content-Encoding': 'unknown' }), unknown)
    assert.deepEqual(await send('{}', { 'Content-Type': 'application/json; charset=unknown' }), unknown)
  })
  await t.test('a database that says nothing does not keep a host waiting', async () => {
    const silent = { db: { db: { admin: () => ({ command: () => new Promise(() => {}) }) } } }
    const server = createApp(silent, config).listen(0, '127.0.0.1')
    await once(server, 'listening')
    try {
      const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/v1/health/ready')
      assert.deepEqual([response.status, await response.json()], [503, { ready: false }])
    } finally {
      await new Promise((resolve) => server.close(resolve))
    }
  })
  await t.test('pages only run what belongs to them', async () => {
    const website = fs.mkdtempSync(path.join(os.tmpdir(), 'money-website-'))
    const index = path.join(website, 'index.html')
    fs.writeFileSync(index, '<style>a{}</style><script>1</script><script type="module" src="/a.js"></script>')
    fs.writeFileSync(path.join(website, 'favicon.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>')
    const server = createApp(store, { ...config, website, production: true }).listen(0, '127.0.0.1')
    await once(server, 'listening')
    const at = 'http://127.0.0.1:' + server.address().port
    const rule = (response, name) =>
      response.headers
        .get('content-security-policy')
        .split('; ')
        .filter((one) => one.startsWith(name + ' '))
    try {
      const home = await fetch(at + '/')
      const html = await home.text()
      const [, nonce] = /<style nonce="([^"]+)">/.exec(html)
      assert.ok(html.includes(`<script nonce="${nonce}">1`))
      assert.ok(html.includes('<script type="module" src="/a.js">'))
      for (const name of ['script-src', 'style-src'])
        assert.deepEqual(rule(home, name), [`${name} 'self' 'nonce-${nonce}'`])
      assert.doesNotMatch(home.headers.get('content-security-policy'), /unsafe/)
      assert.deepEqual(rule(home, 'default-src'), ["default-src 'none'"])
      assert.deepEqual(rule(home, 'form-action'), ["form-action 'self'"])
      assert.match(home.headers.get('permissions-policy'), /camera=\(\)/)
      assert.equal(home.headers.get('cache-control'), 'no-store')
      // It is read once, and gets a new nonce every time.
      fs.writeFileSync(index, 'something else')
      const again = await (await fetch(at + '/')).text()
      assert.ok(again.includes('<script nonce="') && !again.includes(nonce))
      // A second rule of the same name would be ignored by browsers.
      assert.deepEqual(rule(await fetch(at + '/account/login'), 'form-action'), ["form-action 'none'"])
      const icon = await fetch(at + '/favicon.svg')
      assert.equal(icon.headers.get('cache-control'), 'public, max-age=86400')
      const missing = await fetch(at + '/robots.txt')
      assert.deepEqual([missing.status, missing.headers.get('cache-control')], [404, 'no-store'])
    } finally {
      await new Promise((resolve) => server.close(resolve))
      fs.rmSync(website, { recursive: true })
    }
  })
  await t.test('after a move the old address leads to the new one, and phones notice nothing', async () => {
    const old = 'http://old.example.test'
    const at = (path, options = {}) =>
      fetch(config.origin + path, {
        redirect: 'manual',
        ...options,
        // What a host in front of this server says the caller has asked for.
        headers: { 'X-Forwarded-Host': 'old.example.test', ...options.headers },
      })
    const goesTo = async (path, options) => (await at(path, options)).headers.get('location')
    const pages = ['/', '/index.html', '/?test=1', '/account/login', '/account/verify']
    for (const path of pages) assert.equal(await goesTo(path), null, 'nothing has moved yet')
    const save = (origin) =>
      at('/api/v1/auth/recovery', { method: 'POST', body: '{}', headers: { Origin: origin } })
    config.oldOrigin = old
    try {
      for (const path of pages) {
        assert.equal(await goesTo(path), config.origin + path)
        assert.equal((await at(path)).status, 302, 'never for good, so that it can be taken back')
        assert.equal(await goesTo(path, { headers: { 'X-Forwarded-Host': 'new.example.test' } }), null)
      }
      // Nobody can use this to lead people somewhere else.
      assert.equal(await goesTo('//elsewhere.test/'), null)
      for (const path of [
        '/api/v1/health/live',
        '/api/v1/me',
        '/account/account.js',
        '/favicon.svg',
        '/assets/x.js',
      ])
        assert.equal(await goesTo(path), null, path)
      const native = { 'X-Client': 'native', 'Content-Type': 'application/json' }
      const signIn = await at('/api/v1/auth/sessions', {
        method: 'POST',
        headers: native,
        body: JSON.stringify({ email, password }),
      })
      assert.equal(signIn.status, 201)
      // A page that is still open there may save, with its own proof as always. Any other website may not.
      const csrf = await at('/api/v1/auth/csrf')
      const nonce = (await csrf.json()).data.csrf
      const page = (origin, headers) =>
        at('/api/v1/auth/recovery/check', {
          method: 'POST',
          headers: {
            Origin: origin,
            Cookie: 'mm_csrf=' + nonce,
            'Content-Type': 'application/json',
            ...headers,
          },
          body: '{}',
        })
      const proof = { 'X-CSRF-Token': nonce }
      assert.equal((await page(old, proof)).status, 422)
      assert.equal((await page(old)).status, 403)
      assert.equal((await page('http://elsewhere.test', proof)).status, 403)
      assert.equal((await save(old)).status, 403)
    } finally {
      delete config.oldOrigin
    }
  })
  await t.test('callers are told their own address', async () => {
    const answer = await fetch(config.origin + '/api/v1/health/live', {
      headers: { 'X-Forwarded-For': '203.0.113.7' },
    })
    assert.deepEqual(await answer.json(), { live: true, version: 'local', email: 'off', you: '203.0.113.7' })
  })
  await t.test('guessing one account from many addresses is slowed down too', async () => {
    const attempt = async (email, i) => {
      const { status } = await fetch(config.origin + '/api/v1/auth/sessions', {
        method: 'POST',
        headers: {
          ...{ 'X-Client': 'native', 'Content-Type': 'application/json' },
          'X-Forwarded-For': '198.51.100.' + i,
        },
        body: JSON.stringify({ email, password: 'not-the-password' }),
      })
      return status
    }
    const found = []
    for (let i = 0; i < 52; i += 13)
      found.push(
        ...(await Promise.all(Array.from({ length: 13 }, (_, k) => attempt('Someone@example.test', i + k))))
      )
    assert.deepEqual([found.filter((x) => x === 401).length, found.filter((x) => x === 429).length], [50, 2])
    assert.equal(await attempt('another@example.test', 90), 401)
  })
  await t.test('whoever is signed in is counted alone, wherever they ask from', async () => {
    const { token } = (await client()('auth/sessions', { email, password }, { status: 201 })).data
    const attempt = async (i) => {
      const { status } = await fetch(config.origin + '/api/v1/me/password', {
        method: 'PUT',
        headers: {
          ...{ 'X-Client': 'native', 'Content-Type': 'application/json' },
          Authorization: 'Bearer ' + token,
          'X-Forwarded-For': '192.0.2.' + i,
        },
        body: JSON.stringify({ password: 'another-password', currentPassword: 'not-the-password' }),
      })
      return status
    }
    const found = await Promise.all(Array.from({ length: 27 }, (_, i) => attempt(i)))
    assert.deepEqual([...new Set(found)].sort(), [403, 429])
    assert.equal(await attempt(99), 429)
  })
  await t.test('guessing a password is slowed down, signing in is not', async () => {
    const attempt = (word) =>
      client()('auth/sessions', { email, password: word }, { status: [201, 401, 429] })
    for (let i = 0; i < 30; i++) assert.ok((await attempt(password)).data.token)
    const guesses = await Promise.all(Array.from({ length: 25 }, () => attempt('not-the-password')))
    assert.ok(guesses.some((answer) => answer.error.code === 'SIGN_IN'))
    assert.equal((await attempt(password)).error.code, 'RATE_LIMIT')
  })
})
