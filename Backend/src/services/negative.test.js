// Values that no app sends, in every field of every request that changes something. Each has to be refused or saved
// exactly as it is answered. Nothing may be called a mistake of the server, and what is refused may not change anything.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { startTest, createClient } = require('../db/testStore')
const { validateLedger } = require('./validation')
const { understand } = require('../assistant/understand')
const { answerTo } = require('../assistant/answer')
const { scope } = require('../assistant/shape')
const { migrateLedger } = require('../../../Frontend/src/domain/storage.js')
const { demoBills, sample } = require('../../../Frontend/tests/fixtures/ledger.js')

const today = '2026-12-27'
const odd = {
  nothing: [undefined, null, '', [], {}],
  kinds: [true, 7, 'x', [null], { $gt: '' }],
  numbers: [-1, 1.5, 1e308, 1000000000000],
  texts: ['x'.repeat(5000), 'half \ud83d', 'zero \0', '__proto__', '<img src=x>', '👩‍👩‍👧'],
  dates: ['0000-00-00', '1899-12-31', '2026-02-30', '9999-12-31', '24:00'],
}
const values = Object.values(odd).flat()

const entry = {
  type: 'expense',
  amount: 4500,
  date: today,
  time: '09:15',
  cat: 'food',
  note: 'Lunch',
  level: 1,
}
const bill = {
  ...{ name: 'Rent', template: 0, start: '2026-12-29', interval: 1, variable: false, amount: 950000 },
  ...{ level: 0, lead: 3, cat: 'food', anchor: 29, end: '', notes: 'x' },
}
const category = {
  name: 'Toys',
  level: 1,
  icon: 'paw',
  tint: 'a',
  fixed: false,
  archived: false,
  pinned: false,
}
const goal = { name: 'Laptop', target: 8000000, monthly: 500000, saved: 5 }
const seen = { from: '2026-12-01', to: '2026-12-31', unit: 'month', cats: ['food'], text: 'x', point: today }
/** One good request for each address, for the odd values to go into. */
const good = [
  ['post', 'entries', { ...entry, allowDuplicate: true, newCategory: undefined }],
  [
    'post',
    'entries',
    { type: 'borrow', amount: 5, date: today, time: '08:00', note: 'Ravi', due: '2027-01-01' },
  ],
  ['post', 'entries', { ...entry, cat: 'fresh', newCategory: { ...category, id: 'fresh' } }],
  ['patch', 'entries/one', entry],
  ['post', 'entries/batch', { entries: [{ ...entry, separate: true }] }],
  ['post', 'categories', category],
  ['patch', 'categories/mine', category],
  [
    'patch',
    'plan',
    {
      opening: { start: '2026-11-01', opening: 100, included: '2026-10' },
      rate: { since: '2026-12', salary: 5000000, payday: 1 },
      plan: { since: '2026-12', budget: 2500000, fixed: 1, fixedDay: 5 },
    },
  ],
  ['put', 'settings/reminder', { reminder: '21:15', enabled: true }],
  ['post', 'bills', bill],
  ['post', 'bills/batch', { bills: [bill] }],
  ['patch', 'bills/rent/occurrences/2026-12-29', { amount: 5, due: '2026-12-30', dismissed: true }],
  ['post', 'bills/rent/revisions', { cutoff: '2026-12-29', details: bill }],
  ['post', 'bills/rent/payments', { original: '2026-12-29', amount: 5, date: today, separate: true }],
  ['post', 'goals', goal],
  ['patch', 'goals/save', { ...goal, add: 5, done: false }],
  ['post', 'hints', { words: 'some words', cat: 'food' }],
  ['patch', 'me/preferences', { chart: 'Pace', dayFirst: true }],
  [
    'post',
    'reports',
    { kind: 'crash', what: 'Error', place: ['x (a.js:1:2)'], screen: 'Home', note: 'Hello', ago: 5 },
  ],
  ['patch', 'assistant/settings', { on: true, history: true }],
  ['post', 'assistant/turns', { key: 'x', question: 'How much this month?', scope: seen }],
  ['post', 'assistant/insights', { from: '2026-12-01', to: today, ask: true }],
  ['post', 'assistant/icon', { name: 'papaya', automatic: false }],
  ['post', 'assistant/read', { text: 'papaya 90', kind: 'entries' }],
  ['post', 'assistant/conversations/search', { text: 'x' }],
]
/** Every place inside a value, as the names that lead to it. */
const places = (value, at = []) =>
  value && typeof value === 'object'
    ? [at, ...Object.entries(value).flatMap(([name, inner]) => places(inner, [...at, name]))]
    : [at]
function put(value, [name, ...rest], replacement) {
  if (name === undefined) return replacement
  const copy = Array.isArray(value) ? [...value] : { ...value }
  copy[name] = put(copy[name], rest, replacement)
  return copy
}

test('odd values are refused, or saved as they are answered', async (t) => {
  const { config, owner, close } = await startTest({
    requestsPerMinute: 1e6,
    questionsPerMinute: 1e6,
    reportsPerHour: 1e6,
  })
  t.after(close)
  const client = createClient(config)
  await client('auth/sessions', { email: owner.email, password: owner.password }, { status: 201 })
  const { data } = await client('imports/validate', { ledger: { ...sample(), bills: demoBills() } })
  await client('imports/' + data.importId + '/commit', { confirmed: true }, { status: 201 })
  await client('entries', { ...entry, id: 'one', amount: 1 })
  await client('categories', { ...category, id: 'mine', name: 'Mine' })
  await client('bills', { ...bill, id: 'rent' })
  await client('goals', { ...goal, id: 'save' })

  const problems = t.mock.method(console, 'error', () => {})
  let refused = 0
  for (const [method, path, body] of good)
    for (const at of places(body))
      for (const [i, value] of values.entries()) {
        // The whole request once with each value, and every field with its share of them. All shares come up.
        if (at.length && (i + at.join().length + path.length) % 3) continue
        const sent = put(body, at, value) ?? null
        if (path === 'assistant/turns' && sent?.key === 'x') sent.key = randomUUID()
        const what = `${method} ${path} ${at.join('.')} = ${JSON.stringify(value)?.slice(0, 40)}`
        const before = client.db
        // The client itself checks that the answer is as promised, and leads to exactly what is stored.
        const answer = await client(path, sent, {
          method: method.toUpperCase(),
          status: [200, 202, 400, 403, 404, 409, 413, 422],
        }).catch((error) => assert.fail(what + '\n' + error.message))
        if (answer.error) refused++
        if (answer.error) assert.equal(client.db, before, what)
        // Everything can be taken back, so the next value finds the same ledger.
        if (answer.meta?.operation) await client('operations/' + answer.meta.operation + '/undo', {})
        assert.equal(problems.mock.callCount(), 0, what)
      }
  assert.ok(refused > 500)
})

test('odd headers and addresses are refused', async (t) => {
  const { config, owner, close } = await startTest()
  t.after(close)
  const client = createClient(config)
  await client('auth/sessions', { email: owner.email, password: owner.password }, { status: 201 })
  await client('ledger', {}, { status: 201 })
  const income = { type: 'income', amount: 5, date: today, time: '09:00' }
  for (const version of ['', 'x', '-1', '1.5', '1e3', '9'.repeat(20)])
    await client('entries', income, { version, status: 422 })
  for (const key of ['short', 'x'.repeat(101), 'with a space in it', '$'.repeat(20)])
    await client('entries', income, { key, status: 400 })
  for (const [path, status] of [
    ['entries/' + encodeURIComponent('../../me'), 404],
    ['entries/%00', 404],
    ['entries/%E0%A4%A', 400],
    ['entries/__proto__', 404],
    ['goals/constructor', 404],
    ['hints/' + 'x'.repeat(5000), 404],
  ])
    await client(path, undefined, { method: 'DELETE', status })
  for (const date of ['2026-12-28', '2026-02-30', 'today', '__proto__', '1899-12-31'])
    await client('reviews/' + date, {}, { method: 'PUT', status: 422 })
  for (const since of ['x', '1.2.3', 'a'.repeat(24) + '.1.20261227', '%00', '&since=2'])
    assert.ok((await client('ledger/changes?since=' + since)).data.ledger)
  for (const id of ['x', 'a'.repeat(24), '%24ne', 'a'.repeat(5000)]) {
    await client('assistant/conversations/' + id, undefined, { status: 404 })
    await client('operations/' + id + '/undo', {}, { status: 409 })
    await client('imports/' + id + '/commit', { confirmed: true }, { status: 409 })
  }
  for (const before of ['x', '2026-12-27', '1'])
    await client('assistant/conversations/' + 'a'.repeat(24) + '?before=' + before, undefined, {
      status: 422,
    })
  assert.equal(client.db.rows.length, 0)
})

test('a damaged backup is refused with a reason', () => {
  const now = today + 'T21:30:00.000Z'
  const whole = migrateLedger({ ...sample(), bills: demoBills() })
  const small = { ...whole, rows: whole.rows.slice(0, 12) }
  small.goals = [{ ...goal, id: 'g' }]
  small.hints = [{ id: 'h', words: 'whey', cat: 'food' }]
  let accepted = 0
  for (const at of places(small)) {
    if (!at.length) continue
    for (const value of values) {
      const damaged = JSON.parse(JSON.stringify(put(small, at, value)))
      try {
        validateLedger(migrateLedger(damaged), now)
        accepted++
      } catch (error) {
        const known = error.public || error.name === 'ZodError'
        assert.ok(known, `${at.join('.')} = ${JSON.stringify(value)?.slice(0, 40)}: ${error.stack}`)
      }
    }
  }
  assert.ok(accepted > 0)
  // One request may not keep the server busy for everybody else.
  const old = { ...whole.bills.find((b) => b.interval === 1), start: '1900-01-01', anchor: 1, changes: {} }
  const many = Array.from({ length: 1000 }, (_, i) => ({ ...old, id: 'b' + i, group: 'b' + i }))
  const rows = small.rows.filter((row) => !row.bill)
  assert.throws(() => validateLedger({ ...small, rows, bills: many }, now), /began too long ago/)
  validateLedger({ ...small, rows, bills: many.slice(0, 15) }, now)
})

test('a question about any time gets an answer, and the next one can follow it', () => {
  const db = migrateLedger({ ...sample(), bills: demoBills() })
  for (const time of [
    'on 1899-12-31',
    'in december 0001',
    'on 5/5/1700',
    'in march 1850',
    'the last 999 years',
    'in december 9999',
    'on 9999-12-31',
    'since 1700',
  ])
    for (const ask of [
      'How much did I spend',
      'Top categories',
      'List entries',
      'Compare spending',
      'Chart',
    ]) {
      const question = ask + ' ' + time
      const { scope: next } = answerTo(question, understand(question, undefined, db, today), db, today)
      const { error } = scope.safeParse(JSON.parse(JSON.stringify(next)))
      assert.equal(error, undefined, question)
      answerTo('And on dining?', understand('And on dining?', next, db, today), db, today)
    }
})
