// What the server makes of a change that is told as a request. The same rules are in Backend/src/services/money.js.
// Working it out here too shows the change at once, and without a connection.
import { recordBill, rule, successor, unpaid } from './bills.js'
import { changeEntry, datePart, upsert } from './model.js'

function find(list, id) {
  const item = list.find((other) => other.id === id)
  if (!item) throw Error('This is no longer here.')
  return item
}

/** One row of a sentence: an entry, or the payment of a bill. */
function addEntry(db, { bill, existing, ...row }, today) {
  // This only told the form not to ask about a double again.
  delete row.separate
  if (!bill) {
    if (row.type !== 'expense') return changeEntry(db, row)
    const category = find(db.cats, row.cat)
    return changeEntry(db, { ...row, level: row.level ?? category.level, fixed: !!category.fixed })
  }
  const item = unpaid(db, today).find(({ b, original }) => b.id === bill.id && original === bill.original)
  if (!item) throw Error('This bill was already paid, skipped or changed.')
  if (existing) return recordBill(db, item, {}, today, existing)
  const { id, amount, date, time, cat = item.b.cat, level = item.b.level } = row
  return recordBill(db, item, { id, amount, date, time, cat, level }, today)
}

function addBill(db, { replaces, ...details }, today) {
  if (!replaces) return { ...db, bills: [...db.bills, { ...rule(), ...details, group: details.id }] }
  const next = successor(db, find(db.bills, replaces), today, details, today)
  // The bill that takes over is the last one, and its id is already chosen.
  const last = next.bills.at(-1)
  return { ...next, bills: [...next.bills.slice(0, -1), { ...last, id: details.id }] }
}

function changeGoal(goal, { add, ...change }, today) {
  const next = { ...goal, ...change }
  return add ? { ...next, saved: next.saved + add, last: datePart(today) } : next
}

function remember(hints, hint) {
  const known = hints.some(({ words }) => words === hint.words)
  if (!known) return [...hints, hint]
  return hints.map((old) => (old.words === hint.words ? { ...old, cat: hint.cat } : old))
}

/** The ledger after a request. Throws what is wrong with it, in words for the person. */
export function apply(db, [path, details, method = 'post'], today) {
  const { goals = [], hints = [] } = db
  const [, kind, id] = path.split('/')
  if (path === '/entries/batch') return details.entries.reduce((now, row) => addEntry(now, row, today), db)
  if (path === '/bills/batch') return details.bills.reduce((now, bill) => addBill(now, bill, today), db)
  if (path === '/plan') {
    const { rate, plan } = details
    return {
      ...db,
      ...(rate && { rates: upsert(db.rates, rate) }),
      ...(plan && { plans: upsert(db.plans, plan) }),
    }
  }
  if (kind === 'goals') {
    if (method === 'post') return { ...db, goals: [...goals, details] }
    const goal = find(goals, id)
    if (method === 'delete') return { ...db, goals: goals.filter((other) => other !== goal) }
    return { ...db, goals: goals.map((other) => (other === goal ? changeGoal(goal, details, today) : other)) }
  }
  if (kind === 'hints') {
    if (method === 'post') return { ...db, hints: remember(hints, details) }
    return { ...db, hints: hints.filter((hint) => hint.id !== id) }
  }
  throw Error('This change is not known here.')
}
