import test from 'node:test'
import assert from 'node:assert/strict'
import { healthRows, healthTitle } from '../src/domain/control.js'
import { isControl, leads } from '../src/domain/people.js'
import { createReports } from '../src/domain/reports.js'

const boss = { role: 'Super admin' }
const server = {
  version: '0123456789abcdef',
  started: '2026-12-31T18:30',
  email: 'ok',
  codes: 'email',
  codesFor: 'everyone',
  ai: { ready: true, reason: '' },
  app: '3.0.0 (20)',
}
const text = (change, name) => healthRows({ ...server, ...change }).find((row) => row.name === name)

test('who opens the control centre', () => {
  assert.equal(isControl(boss, null), true)
  // From before version 3, with money in the same account.
  assert.equal(isControl(boss, { rows: [] }), false)
  for (const role of ['Member', 'Admin', undefined]) {
    assert.equal(isControl({ role }, null), false)
    assert.equal(leads({ role }, { role: 'Member' }), false)
  }
  assert.deepEqual([leads(boss, { role: 'Member' }), leads(boss, boss)], [true, false])
})

test('what the server can do, in words', () => {
  assert.deepEqual(
    healthRows(server).map((row) => row.name),
    ['Emails', 'Codes to sign in', 'AI', 'Phone app', 'Server']
  )
  assert.equal(text({}, 'Server').text, '0123456, running since 31 December, 6:30 pm')
  assert.deepEqual([text({}, 'Emails').tone, text({ email: 'failing' }, 'Emails').tone], ['good', 'warn'])
  for (const email of ['ok', 'off', 'failing', 'checking', 'something new']) assert.ok(text({ email }, 'Emails').text)
  // A server may still say "admins", and there are none any more.
  assert.equal(
    text({ codesFor: 'admins' }, 'Codes to sign in').text,
    text({ codesFor: 'super' }, 'Codes to sign in').text
  )
  const ai = (reason, hint) => text({ ai: { ready: false, reason, hint } }, 'AI').text
  assert.equal(ai('no-key', 'Add GROQ_API_KEY.'), 'Add GROQ_API_KEY.')
  assert.match(ai('auth'), /did not take the key/)
  assert.equal(ai('something new'), 'Rests for a while')
  assert.equal(text({ app: '' }, 'Phone app').text, 'Nobody is told about a new one')
})

test('the one thing to know comes first', () => {
  const list = [{ state: 'new' }, { state: 'seen' }]
  const space = { used: 1, most: 100 }
  assert.equal(healthTitle({ list: null, space: null, server: null }), '')
  assert.equal(healthTitle({ list: [], space, server }), 'Everything works')
  assert.equal(healthTitle({ list, space, server }), '1 new error report')
  assert.equal(healthTitle({ list, space, server: { ...server, email: 'failing' } }), 'No emails can be sent')
  assert.equal(healthTitle({ list, space: { used: 80, most: 100 }, server }), 'The database fills up')
})

test('the reports are there, also with a server that cannot say yet what it can do', async () => {
  const account = {
    get: () => ({ me: { id: 'u1' } }),
    async call(path) {
      if (path === '/admin/server') throw Object.assign(Error('Unknown API route.'), { status: 404 })
      return { data: { reports: [], space: { used: 1, most: 100 } } }
    },
  }
  const reports = createReports(account)
  await reports.load()
  assert.deepEqual(reports.get(), { list: [], space: { used: 1, most: 100 }, server: null, problem: '' })
})
