const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { checkAnswer, file, requests, written } = require('./contract')
const commands = require('../../../Frontend/src/domain/commands.js')
const { fresh } = require('../../../Frontend/src/domain/model.js')
const { rule } = require('../../../Frontend/src/domain/bills.js')
const { demoBills, sample } = require('../../../Frontend/tests/fixtures/ledger.js')

test('openapi.json is what the server really does', () => {
  // If this fails, look at what changed. If both apps can live with it, run "npm run contract".
  assert.equal(readFileSync(file, 'utf8').replace(/\r\n/g, '\n'), written())
})

test('every request has its answer written down', () => {
  for (const { name, answer, plain } of requests) assert.ok(answer || plain, name)
  assert.equal(new Set(requests.map(({ name }) => name)).size, requests.length)
})

test('an answer with something more, less or else is noticed', () => {
  const meta = { requestId: crypto.randomUUID(), asOf: '2026-12-27T21:30:00.000Z' }
  const good = { data: { ok: true }, meta }
  checkAnswer('DELETE', '/auth/session', 200, good)
  for (const [path, status, body] of [
    ['/auth/session', 200, { ...good, data: { ok: true, password: 'x' } }],
    ['/auth/session', 200, { data: {}, meta }],
    ['/auth/session', 200, { data: { ok: true } }],
    ['/auth/session', 201, good],
    ['/auth/nothing', 200, good],
    ['/auth/session', 500, good],
    ['/auth/session', 401, { error: { code: 'AUTH_REQUIRED', message: 'Sign in.' } }],
  ])
    assert.throws(() => checkAnswer('DELETE', path, status, body), JSON.stringify([path, status, body]))
})

test('everything the apps send is something the server accepts', () => {
  const { rows, cats, plans, rates } = sample()
  const [bill] = demoBills()
  const goal = { id: 'g1', name: 'Laptop', target: 8000000, monthly: 500000, saved: 0 }
  const changes = {
    ...Object.fromEntries(rows.slice(0, 12).map((row, i) => ['an entry ' + i, commands.entryCommand(row)])),
    'an entry in a new category': commands.entryCommand(rows[0], { category: cats[0] }),
    'an edited entry': commands.entryCommand(rows[0], { edit: true, allowDuplicate: true }),
    'a deleted entry': commands.deleteEntryCommand('r1'),
    'several entries': commands.addEntriesCommand([{ ...rows.find((x) => x.type === 'expense'), id: 'r1' }]),
    'a category': commands.addCategoryCommand(cats[0]),
    'an edited category': commands.editCategoryCommand('food', { pinned: true }),
    'a bill': commands.addBillCommand({ ...rule(), ...bill }),
    'several bills': commands.addBillsCommand([commands.addBillCommand(bill)[1]]),
    'a changed bill': commands.reviseBillCommand(bill, { ...bill, id: 'b2' }, '2026-12-29'),
    'a paused bill': commands.billCommand(bill, 'pause'),
    'a bill that starts again': commands.billCommand(bill, 'resume', { id: 'b3', start: '2027-01-01' }),
    'a stopped bill': commands.billCommand(bill, 'end'),
    'a payment': commands.billCommand(bill, 'payments', {
      original: '2026-12-29',
      amount: 1,
      date: '2026-12-29',
    }),
    'another date': commands.occurrenceCommand({ b: bill, original: '2026-12-29' }, { skip: true }),
    'a goal': commands.addGoalCommand(goal),
    'an edited goal': commands.editGoalCommand('g1', { add: 100 }),
    'a deleted goal': commands.deleteGoalCommand('g1'),
    'a remembered category': commands.rememberCommand({ id: 'h1', words: 'whey', cat: 'food' }),
    'a forgotten one': commands.forgetCommand('h1'),
    'a checked day': commands.reviewCommand('2026-12-26'),
    'the reminder': commands.reminderCommand({ reminder: '21:30', enabled: true }),
    'the plan': commands.planCommand({ opening: sample(), rate: rates[0], plan: plans[0] }),
    'the first ledger': commands.startCommand(fresh('2026-12-27')),
  }
  for (const [name, [path, body, method = 'post']] of Object.entries(changes)) {
    const request = requests.find(
      (x) => x.method === method && new RegExp('^' + x.path.replace(/:\w+/g, '[^/]+') + '$').test(path)
    )
    assert.ok(request, `${name}: ${method} ${path} is not in the list`)
    // On its way to the server, what is undefined is left out.
    if (request.body) request.body.parse(JSON.parse(JSON.stringify(body ?? {})))
    else assert.deepEqual(JSON.parse(JSON.stringify(body ?? {})), {}, name)
  }
})
