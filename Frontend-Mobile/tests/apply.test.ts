import { apply } from '@/domain/apply.js'
import { rule, unpaid } from '@/domain/bills.js'
import {
  addBillsCommand,
  addEntriesCommand,
  addGoalCommand,
  deleteGoalCommand,
  editGoalCommand,
  forgetCommand,
  planCommand,
  rememberCommand,
} from '@/domain/commands.js'
import { effective, fresh } from '@/domain/model.js'
import { migrateLedger } from '@/domain/storage.js'
import type { LedgerData } from '@/types'

const today = '2026-12-27'
const wifi = { ...rule(), id: 'wifi', group: 'wifi', name: 'Wi-Fi', amount: 79900, start: '2026-12-20', level: 0 }
// What a screen sends for a new bill. The server gives it its group.
const { id: _id, group: _group, ...draft } = rule()
const db: LedgerData = { ...migrateLedger(fresh('2026-12-01')), bills: [wifi] }
const entry = { type: 'expense', date: today, time: '10:00', note: 'Lunch', cat: 'food' } as const

test('entries take the usual priority of their category, and the ledger given stays as it was', () => {
  const before = JSON.stringify(db)
  const next = apply(db, addEntriesCommand([{ ...entry, id: 'a', amount: 12000 }]), today)
  const { level, fixed } = db.cats.find((cat) => cat.id === 'food')!
  expect(next.rows).toMatchObject([{ id: 'a', amount: 12000, level, fixed: !!fixed }])
  expect(JSON.stringify(db)).toBe(before)
})

test('all entries of a sentence are saved, or none', () => {
  const rows = [
    { ...entry, id: 'a', amount: 12000 },
    { ...entry, id: 'b', amount: 6000, cat: 'gone' },
  ]
  expect(() => apply(db, addEntriesCommand(rows), today)).toThrow('This is no longer here.')
})

test('an entry can pay a bill once, with a new expense or one that is there already', () => {
  const [{ b, original }] = unpaid(db, today)
  const bill = { id: b.id, original }
  const paid = apply(db, addEntriesCommand([{ ...entry, id: 'a', amount: 79900, bill }]), today)
  expect(paid.rows[0]).toMatchObject({ id: 'a', fixed: true, bill: { series: 'wifi', original } })
  expect(unpaid(paid, today).some((item) => item.original === original)).toBe(false)
  expect(() => apply(paid, addEntriesCommand([{ ...entry, id: 'b', amount: 79900, bill }]), today)).toThrow(
    'already paid'
  )
  const saved = apply(db, addEntriesCommand([{ ...entry, id: 'old', amount: 79900 }]), today)
  const linked = apply(saved, addEntriesCommand([{ ...entry, id: 'new', amount: 79900, bill, existing: 'old' }]), today)
  expect(linked.rows).toHaveLength(1)
  expect(linked.rows[0]).toMatchObject({ id: 'old', note: 'Lunch', bill: { series: 'wifi' } })
})

test('a bill is added under its own id, or takes over from another one', () => {
  const gym = { ...draft, id: 'gym', name: 'Gym', amount: 150000, start: '2027-01-05' }
  const added = apply(db, addBillsCommand([gym]), today)
  expect(added.bills.at(-1)).toMatchObject({ id: 'gym', group: 'gym', name: 'Gym', status: 'active' })
  const faster = { ...draft, id: 'faster', name: 'Wi-Fi', amount: 99900, start: '2027-01-20', replaces: 'wifi' }
  const replaced = apply(db, addBillsCommand([faster]), today)
  expect(replaced.bills.find((bill) => bill.id === 'wifi')?.status).toBe('ended')
  expect(replaced.bills.at(-1)).toMatchObject({ id: 'faster', group: 'wifi', amount: 99900, status: 'active' })
})

test('a goal is made, filled, changed and deleted', () => {
  const goal = { id: 'g', name: 'Laptop', target: 8000000, monthly: 500000, saved: 0 }
  const made = apply(db, addGoalCommand(goal), today)
  const filled = apply(made, editGoalCommand('g', { add: 500000 }), today)
  expect(filled.goals).toEqual([{ ...goal, saved: 500000, last: '2026-12' }])
  expect(apply(filled, editGoalCommand('g', { done: true }), today).goals![0]).toMatchObject({ done: true })
  expect(apply(filled, deleteGoalCommand('g'), today).goals).toEqual([])
  expect(() => apply(db, deleteGoalCommand('g'), today)).toThrow()
})

test('the same words are remembered once', () => {
  const one = apply(db, rememberCommand({ id: 'h1', words: 'gym', cat: 'food' }), today)
  const two = apply(one, rememberCommand({ id: 'h2', words: 'gym', cat: 'health' }), today)
  expect(two.hints).toEqual([{ id: 'h1', words: 'gym', cat: 'health' }])
  expect(apply(two, forgetCommand('h1'), today).hints).toEqual([])
})

test('a plan changes only what it names', () => {
  const plan = { since: '2027-01', budget: 2200000, fixed: 900000, fixedDay: null }
  const next = apply(db, planCommand({ plan }), today)
  expect(effective(next.plans, '2027-01')).toMatchObject({ budget: 2200000, fixed: 900000 })
  expect(next.rates).toBe(db.rates)
})

test('what it does not know is refused', () => {
  expect(() => apply(db, ['/elsewhere', {}], today)).toThrow()
})
