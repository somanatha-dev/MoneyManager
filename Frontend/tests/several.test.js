// What a device remembers about the accounts on it. See src/domain/several.js.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { aliasOf, personProblem } from '../src/domain/people.js'
import { aliasHint, circlesTitle, colourOf, isList, lineOf, signedOutOf, withAccount, withoutAccount } from '../src/domain/several.js'

const me = (id, name, role = 'Member') => ({ id, name, email: name + '@example.test', role, phone: '98', revision: 3 })

test('a list keeps its order, one card for each, and nothing that it does not need', () => {
  let list = withAccount([], me('0a', 'Asha'))
  list = withAccount(list, me('0b', 'Shop'))
  assert.equal(circlesTitle(list.slice(0, 1)), 'Accounts')
  assert.equal(circlesTitle(list), 'Switch account')
  list = withAccount(list, { ...me('0a', 'Asha Rao'), verified: true })
  assert.deepEqual(list.map(({ name }) => name), ['Asha Rao', 'Shop'])
  assert.deepEqual(Object.keys(list[0]), ['id', 'name', 'email', 'role', 'tint'])
  assert.deepEqual(withoutAccount(list, '0a').map(({ id }) => id), ['0b'])
})

test('no two accounts on a device have the same colour, and it stays when another one goes', () => {
  // All of them would get the same one.
  const ids = ['00', '08', '10', '18', '20']
  const list = ids.reduce((all, id) => withAccount(all, me(id, 'A' + id)), [])
  const colours = list.map(colourOf)
  assert.equal(new Set(colours).size, 5)
  assert.deepEqual(withoutAccount(list, '00').map(colourOf), colours.slice(1))
  assert.deepEqual(withAccount(list, me('10', 'Other name')).map(colourOf), colours)
  for (const colour of colours) assert.match(colour, /^#[0-9a-f]{6}$/)
  assert.ok(!colours.includes(colourOf(me('00', 'Boss', 'Super admin'))))
})

test('one that was signed out stays, and says so until somebody signs in again', () => {
  const list = signedOutOf(withAccount([], me('0a', 'Asha')), '0a')
  assert.equal(lineOf(list[0]), 'Enter password')
  assert.equal(lineOf(withAccount(list, me('0a', 'Asha'))[0]), '')
  assert.equal(lineOf(me('0c', 'Boss', 'Super admin')), 'Super admin')
})

test('a damaged list is none', () => {
  for (const wrong of [null, {}, 'x', [1], [{ id: 1, name: 'x' }], [{ id: 'x' }]]) assert.equal(isList(wrong), false)
  assert.equal(isList([]), true)
})

test('another address for the same inbox, where that is known to work', () => {
  assert.equal(aliasOf(' Asha@Gmail.com ', 'two'), 'asha+two@gmail.com')
  assert.equal(aliasOf('asha+shop@gmail.com', 'two'), 'asha+two@gmail.com')
  for (const other of ['asha@example.test', 'asha', '@gmail.com', 'asha@gmail.com.evil.test']) assert.equal(aliasOf(other, 'two'), '')
  assert.match(aliasHint('asha@example.test', 'money'), /address of its own/)
  const others = [me('0a', 'Asha')].map((person) => ({ ...person, email: 'asha@gmail.com' }))
  const problem = personProblem({ name: 'Shop', email: 'asha@gmail.com', phone: '' }, others)
  assert.equal(problem, 'Someone already uses that email. For another account, asha+two@gmail.com works too.')
})
