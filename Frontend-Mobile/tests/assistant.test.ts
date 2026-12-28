import { effective } from '@/domain/model.js'
import { accept, promised, type Fields } from '@/features/preview/confirm'
import { billDrafts, fixture, next, readEntries } from '@/features/preview/sample.js'
import type { DraftBill, DraftEntry, ProposalKind } from '@/features/preview/types'

const db = fixture()
const say = (kind: ProposalKind, fields: Fields = {}, more: { entries?: DraftEntry[]; bills?: DraftBill[] } = {}) =>
  accept(db, { id: 'answer', kind, fields, entries: [], bills: [], allow: false, ...more })

test('accepting never changes the ledger it was given', () => {
  const before = JSON.stringify(db)
  say('goal', { title: 'Laptop', target: '80000', payment: '5000' })
  expect(JSON.stringify(db)).toBe(before)
})

test('entries are added once', () => {
  const entries = readEntries('Paid ₹75 for workout today', db, {}).map((row) => ({ ...row, cat: 'food', level: '1' }))
  const result = say('entries', {}, { entries })
  expect(result.rows).toHaveLength(db.rows.length + 1)
  expect(result.confirmed).toEqual(['answer'])
  expect(() => say('entries')).toThrow('Add at least one entry.')
})

test('a goal needs a name and positive amounts', () => {
  const result = say('goal', { title: ' Laptop ', target: '80000', payment: '5000' })
  expect(result.goals?.[0]).toMatchObject({ title: 'Laptop', target: 8000000, payment: 500000 })
  expect(promised(result) - promised(db)).toBe(500000)
  expect(() => say('goal', { title: '', target: '80000', payment: '5000' })).toThrow()
  expect(() => say('goal', { title: 'Laptop', target: '0', payment: '5000' })).toThrow()
})

test('next month’s limit starts next month and cannot be under what is reserved', () => {
  const result = say('budget', { limit: '22000', reserve: '9000' })
  expect(effective(result.plans, next).budget).toBe(2200000)
  expect(effective(result.plans, '2026-12').budget).toBe(effective(db.plans, '2026-12').budget)
  expect(() => say('budget', { limit: '5000', reserve: '9000' })).toThrow()
})

test('a bill that is already there is only replaced when asked', () => {
  const [draft] = billDrafts('Wi-Fi ₹799 every month on the 29th')
  const old = db.bills.find((bill) => bill.name === 'Home Wi-Fi')!
  const same = { ...draft, name: old.name, amount: 89900 }
  expect(() => say('bills', {}, { bills: [same] })).toThrow('Review the existing')
  const result = say('bills', {}, { bills: [{ ...same, replace: old.id }] })
  expect(result.bills.filter((bill) => bill.name === old.name && bill.status === 'active')).toHaveLength(1)
  const added = say('bills', {}, { bills: [{ ...draft, name: 'Gym' }] })
  expect(added.bills).toHaveLength(db.bills.length + 1)
})
