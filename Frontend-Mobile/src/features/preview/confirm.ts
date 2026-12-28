import { slot, successor, validDate } from '@/domain/bills.js'
import { effective, parseAmount, summary, upsert } from '@/domain/model.js'
import { batch, next, projection, start, today } from './sample.js'
import type { DraftBill, DraftEntry, PreviewLedger, ProposalKind, SetupKey } from './types'

export type Fields = Record<string, string>
type Accepted = {
  id: string
  kind: ProposalKind
  fields: Fields
  entries: DraftEntry[]
  bills: DraftBill[]
  /** Adds entries even when they look like ones already there. */
  allow: boolean
}

const amountOf = (text?: string) => parseAmount(text || '')
/** Money already promised each month to goals and savings. */
export const promised = (db: PreviewLedger) =>
  (db.goals || []).reduce((total, goal) => total + goal.payment, 0) + (db.setup?.saving || 0)
export const setupTotal = (fields: Fields) =>
  (amountOf(fields.rent) || 0) + (amountOf(fields.food) || 0) + (amountOf(fields.wifi) || 0)
export const untilPayday = (db: PreviewLedger, fields: Fields) =>
  projection(db, summary(db, start, today).cash, amountOf(fields.amount) || 0, amountOf(fields.saving) || 0)

function addBills(db: PreviewLedger, bills: DraftBill[]): PreviewLedger {
  if (!bills.length) throw Error('Check the interval. Try monthly, one-time or refill schedules.')
  return bills.reduce((result, { replace, ...bill }) => {
    if (bill.interval !== null && (!validDate(bill.start) || !slot(bill, 0)))
      throw Error('Enter a first due date for ' + bill.name + '.')
    if (!bill.variable && !bill.amount) throw Error('Set the fixed amount.')
    const old = result.bills.find(
      (item) => item.status !== 'ended' && item.name.toLowerCase() === bill.name.toLowerCase()
    )
    if (old && replace !== old.id) throw Error('Review the existing ' + bill.name + ' schedule or remove it here.')
    return old ? successor(result, old, today, bill, today) : { ...result, bills: [...result.bills, bill] }
  }, db)
}

function addGoal(db: PreviewLedger, id: string, fields: Fields): PreviewLedger {
  const target = amountOf(fields.target)
  const payment = amountOf(fields.payment)
  if (!target || !payment || !fields.title.trim()) throw Error('Name the goal and enter positive amounts.')
  return { ...db, goals: [...(db.goals || []), { id, title: fields.title.trim(), target, payment, saved: 0 }] }
}

function setBudget(db: PreviewLedger, fields: Fields): PreviewLedger {
  const budget = amountOf(fields.limit)
  const fixed = amountOf(fields.reserve)
  if (budget == null || fixed == null || fixed > budget)
    throw Error('Enter a valid limit and a reserve within that limit.')
  return { ...db, plans: upsert(db.plans, { ...effective(db.plans, next), since: next, budget, fixed }) }
}

function setUp(db: PreviewLedger, fields: Fields): PreviewLedger {
  const names = Object.keys(fields) as SetupKey[]
  if (!names.some((name) => fields[name]) || names.some((name) => fields[name] && amountOf(fields[name]) == null))
    throw Error('Check the amounts or remove unused lines.')
  const result = { ...db }
  const salary = amountOf(fields.salary)
  if (salary) {
    const expected = effective(db.rates, next)
    result.rates = upsert(db.rates, { ...expected, since: next, salary, payday: expected.payday || 1 })
  }
  if (fields.rent || fields.food || fields.wifi)
    result.plans = upsert(db.plans, {
      since: next,
      budget: setupTotal(fields),
      fixed: (amountOf(fields.rent) || 0) + (amountOf(fields.wifi) || 0),
    })
  result.setup = Object.fromEntries(names.map((name) => [name, amountOf(fields[name])]))
  return result
}

function keepScenario(db: PreviewLedger, fields: Fields): PreviewLedger {
  const price = amountOf(fields.amount)
  const saving = amountOf(fields.saving)
  if (!price || saving == null || !untilPayday(db, fields))
    throw Error('Enter the price, savings and a payday in Plan.')
  return { ...db, scenario: { price, saving } }
}

/** The sample ledger once a proposal is accepted. It throws a sentence to show when something is missing. */
export function accept(db: PreviewLedger, { id, kind, fields, entries, bills, allow }: Accepted): PreviewLedger {
  if (kind === 'entries' && !entries.length) throw Error('Add at least one entry.')
  const result = {
    entries: () => batch(db, entries, allow),
    bills: () => addBills(db, bills),
    goal: () => addGoal(db, id, fields),
    budget: () => setBudget(db, fields),
    setup: () => setUp(db, fields),
    purchase: () => keepScenario(db, fields),
  }[kind]()
  return { ...result, confirmed: [...(db.confirmed || []), id] }
}
