const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { startTest } = require('../db/testStore')
const { sample, summary, outstanding, periods } = require('../../../Frontend/src/domain/model.js')
const { demoBills, unpaid } = require('../../../Frontend/src/domain/bills.js')
const { allowance } = require('../../../Frontend/src/domain/allowance.js')
const { spendingGroups } = require('../../../Frontend/src/domain/chartData.js')
const { follow } = require('../../../Frontend/src/domain/sync.js')
const today = '2026-12-27'
const month = (db) => summary(db, '2026-12-01', today)
test('connected API in isolated replica set', async (t) => {
  const { config, secret, messages, store, close } = await startTest()
  t.after(close)
  const email = 'owner@example.test',
    password = 'Test-' + randomUUID()
  function client() {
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
          'If-Match': '"' + version + '"',
          'Idempotency-Key': key,
          'Content-Type': 'application/json',
          ...(auth ? { Authorization: 'Bearer ' + auth } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      })
      const value = await response.json()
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
    return request
  }
  const a = client(),
    b = client()
  await t.test('authentication, one-time setup and origin checks', async () => {
    await a('ledger/changes', null, { status: 401 })
    const setup = { email, name: 'Test admin', password, token: secret }
    await a('auth/setup', setup)
    await a('auth/setup', setup, { status: 422 })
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
    const account = await a('admin/people', { email: 'member@example.test', name: 'Other' }, { status: 201 })
    const id = account.data.person.id
    await b('auth/invitations/accept', { token: account.data.link.split('#')[1], password })
    await b('auth/sessions', { email: 'member@example.test', password }, { status: 201 })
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
    const v = (await a(admin)).data.revision
    const mail = await a(admin + '/recovery', {}, { version: v })
    assert.equal(mail.data.link, undefined)
    await a(admin + '/access', { on: false }, { method: 'PUT', version: v + 1 })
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

  await t.test('recovery reaches only verified owner, rejects replay and revokes old sessions', async () => {
    const mail = 'recipient@example.test',
      newPassword = 'New-' + randomUUID()
    const account = await a('admin/people', { email: mail, name: 'Recipient' }, { status: 201 })
    const link = account.data.link.split('#')[1],
      id = account.data.person.id
    const c = client()
    await c('auth/invitations/accept', { token: link, password })
    await c('auth/invitations/accept', { token: link, password }, { status: 422 })
    await c('auth/sessions', { email: mail, password }, { status: 201 })
    const path = 'admin/people/' + id
    const version = async () => (await a(path)).data.revision
    await a(path + '/recovery', {}, { version: await version(), status: 422 })
    await c('me/email-verifications', { email: mail, currentPassword: password })
    await c('auth/email/confirm', { token: messages.at(-1).link.split('#')[1] })
    await c('auth/sessions', { email: mail, password }, { status: 201 })
    const result = await a(path + '/recovery', {}, { version: await version() })
    assert.equal(messages.at(-1).to, mail)
    const token = messages.at(-1).link.split('#')[1]
    assert.ok(!JSON.stringify(result).includes(token))
    await c('auth/recovery/complete', { token, password: newPassword })
    await c('auth/session', null, { status: 401 })
    await c('auth/recovery/complete', { token, password: newPassword }, { status: 422 })
    await c('auth/sessions', { email: mail, password: newPassword }, { status: 201 })
    await c('me/password', { password, currentPassword: newPassword }, { method: 'PUT' })
    await c('auth/session', null, { status: 401 })
    await c('auth/sessions', { email: mail, password }, { status: 201 })
    await a(path + '/role', { role: 'Admin' }, { method: 'PUT', version: await version() })
    await c('auth/session', null, { status: 401 })
    await c('auth/sessions', { email: mail, password }, { status: 201 })
    await c('admin/people')
    await c('admin/people/' + id + '/access', { on: false }, { method: 'PUT', status: 403 })
    await c('auth/sessions', null, { method: 'DELETE' })
    await c('auth/session', null, { status: 401 })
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
    const { uri } = require('../db/local')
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
    const second = await connect(uri('money_test'), { prefix })
    try {
      const state = await read(second, second.users.base.Types.ObjectId.createFromHexString(owner), today)
      assert.equal(state.meta.revision, result.meta.revision)
      assert.deepEqual(state.ledger, a.db)
    } finally {
      await second.db.close()
    }
    const server = require('../app').createApp(second, config).listen(0, '127.0.0.1')
    await require('node:events').once(server, 'listening')
    try {
      const root = 'http://127.0.0.1:' + server.address().port + '/api/v1/health/'
      assert.equal((await fetch(root + 'live')).status, 200)
      assert.equal((await fetch(root + 'ready')).status, 503)
    } finally {
      await new Promise((resolve) => server.close(resolve))
    }
    await a('operations/' + result.meta.operation + '/undo', {})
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
