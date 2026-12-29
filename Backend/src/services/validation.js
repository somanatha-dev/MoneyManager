const { z } = require('zod')
const { check } = require('../middlewares/access')
const { validDate, slot } = require('../../../Frontend/src/domain/bills.js')
const { validate } = require('../../../Frontend/src/domain/model.js')
const { isLedger } = require('../../../Frontend/src/domain/storage.js')
const strict = z.strictObject
/** What someone typed. Half of an emoji and the invisible character 0 cannot be stored or searched for. */
const text = () => z.string().overwrite((typed) => typed.replaceAll('\0', '').toWellFormed())
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/)
/** The first and the last day there can be. */
const firstDay = '1900-01-01',
  lastDay = '9998-12-31'
const day = z.string().refine((x) => x >= firstDay && x <= lastDay && validDate(x))
const month = z
  .string()
  .regex(/^(?:19\d{2}|[2-9]\d{3})-(0[1-9]|1[0-2])$/)
  .refine((m) => m < '9999')
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
const cash = z.int().min(0).max(999999999999)
const positive = cash.min(1),
  bool = z.boolean(),
  level = z.int().min(0).max(2)
const dateOrEmpty = day.or(z.literal(''))
const dayNumber = z.int().min(1).max(31)
const title = text().trim().min(1).max(160)
const cat = strict({
  id,
  name: title,
  level,
  icon: id.optional(),
  tint: id.optional(),
  fixed: bool.optional(),
  archived: bool.optional(),
  pinned: bool.optional(),
})
const rate = strict({ since: month, salary: cash, payday: dayNumber })
const plan = strict({
  since: month,
  budget: cash.nullable(),
  fixed: cash.default(0),
  fixedDay: dayNumber.nullish(),
})
const override = strict({
  amount: positive.optional(),
  due: day.optional(),
  skip: bool.optional(),
  dismissed: bool.optional(),
})
const billInput = strict({
  name: title,
  template: z.int().min(0).max(7),
  start: dateOrEmpty.optional(),
  interval: z.int().min(0).max(120000).nullable(),
  variable: bool,
  amount: positive.nullable(),
  level,
  lead: z.int().min(0).max(365).nullable(),
  cat: id.or(z.literal('')).optional(),
  anchor: dayNumber.nullish(),
  end: dateOrEmpty.optional(),
  notes: text().max(200).optional(),
})
const bill = billInput.extend({
  id,
  group: id,
  status: z.enum(['active', 'paused', 'ended']),
  changes: z.record(day, override).refine((changes) => Object.keys(changes).length <= 5000),
})
const billLink = strict({
  series: id,
  group: id,
  key: text().max(210),
  original: day.optional(),
  due: day.optional(),
  name: title,
})
const type = z.enum(['expense', 'income', 'salary', 'invest', 'borrow', 'repay'])
const entry = strict({
  type,
  amount: positive,
  date: day,
  time,
  note: text().max(1000).default(''),
  cat: id.optional(),
  level: level.optional(),
  fixed: bool.optional(),
  due: dateOrEmpty.optional(),
  loan: id.optional(),
})
const setup = strict({
  start: day,
  opening: z.int().min(-999999999999).max(999999999999),
  included: month.nullish(),
})
const reminder = strict({ reminder: time, enabled: bool })
const goal = strict({
  id,
  name: text().trim().min(1).max(60),
  target: positive,
  monthly: positive,
  saved: cash.default(0),
  last: month.optional(),
  done: bool.optional(),
})
const hint = strict({ id, words: text().trim().toLowerCase().min(2).max(60), cat: id })
const ledger = setup.extend({
  ...reminder.shape,
  version: z.literal(2),
  rows: z.array(entry.extend({ id, bill: billLink.optional() })).max(100000),
  bills: z.array(bill).max(1000),
  reviewed: z.record(day, bool),
  cats: z.array(cat).max(5000),
  rates: z.array(rate).max(2400),
  plans: z.array(plan).max(2400),
  goals: z.array(goal).max(200).default([]),
  hints: z.array(hint).max(1000).default([]),
})
/** Every date of a bill since it began is worked out for each request, and nobody else is answered meanwhile. */
const mostDates = 30000
function datesSoFar({ status, interval, start }, today) {
  if (status !== 'active' || !interval) return 0
  const [from, to] = [start, today].map((date) => Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)))
  return Math.max(0, (to - from) / interval)
}
function unique(list, key) {
  check(new Set(list.map(key)).size === list.length, 'Duplicate record in this ledger.', 409, 'DUPLICATE')
}
function validateLedger(input, now) {
  const db = ledger.parse(input),
    today = now.slice(0, 10)
  check(isLedger(db) && db.start <= today, 'Check the ledger structure, dates or bill links.')
  check(!db.included || db.included <= today.slice(0, 7), 'Invalid opening salary month.')
  for (const list of [db.rows, db.cats, db.bills, db.goals, db.hints]) unique(list, (r) => r.id)
  for (const list of [db.rates, db.plans]) unique(list, (r) => r.since)
  unique(db.cats, (c) => c.name.toLowerCase())
  unique(
    db.bills.filter((b) => b.status !== 'ended'),
    (b) => b.group
  )
  check(
    Object.keys(db.reviewed).every((d) => d <= today),
    'Review date is in the future.'
  )
  unique(db.hints, (h) => h.words)
  const cats = new Set(db.cats.map((c) => c.id)),
    bills = new Map(db.bills.map((b) => [b.id, b]))
  check(
    db.hints.every((h) => cats.has(h.cat)),
    'Unknown category.'
  )
  for (const b of db.bills) {
    check(!b.cat || cats.has(b.cat), 'Unknown bill category.')
    check(b.interval === null || slot(b, 0), 'Check the schedule dates.')
    check(b.variable || b.amount, 'Set the fixed bill amount.')
    check(!b.anchor || b.interval === null || slot(b, 0) === b.start, 'Invalid calendar anchor.')
  }
  const dates = db.bills.reduce((sum, b) => sum + datesSoFar(b, today), 0)
  check(dates <= mostDates, 'These bills began too long ago. Check their first dates.')
  let total = Math.abs(db.opening)
  for (const r of db.rows) {
    total += r.amount
    check(r.date >= db.start && r.date + 'T' + r.time <= now, 'Check the entry date and time.')
    check(
      r.type === 'expense' ? cats.has(r.cat) && r.level != null : !r.cat && r.level == null && !r.fixed,
      'Check expense category and priority.'
    )
    check(r.type === 'borrow' ? r.note.trim() : !r.due, 'Check the lender and due date.')
    check(r.type === 'repay' ? !!r.loan : !r.loan, 'Check the repayment loan.')
    check(
      r.type !== 'salary' || r.date.slice(0, 7) !== db.included,
      'Salary is already included in opening cash.',
      409,
      'SALARY_INCLUDED'
    )
    if (r.bill) {
      const b = bills.get(r.bill.series),
        k = r.bill
      check(b && b.group === k.group && k.key.startsWith(b.id + ':'), 'Invalid series reference.')
      if (b.interval !== null) {
        check(k.original && k.due && k.key === b.id + ':' + k.original, 'Invalid occurrence reference.')
        const diff =
          (+k.original.slice(0, 4) - Number(b.start.slice(0, 4))) * 12 +
          Number(k.original.slice(5, 7)) -
          Number(b.start.slice(5, 7))
        const index = b.interval ? diff / b.interval : 0
        check(
          index >= 0 && Number.isInteger(index) && slot(b, index) === k.original,
          'Invalid scheduled payment.'
        )
      } else check(!k.original && !k.due, 'Refills have no due date.')
    }
  }
  check(Number.isSafeInteger(total), 'Ledger total is too large.')
  const message = validate(db.rows)
  check(!message, message, 409, 'LEDGER_CONFLICT')
  return db
}
module.exports = {
  z,
  strict,
  text,
  firstDay,
  lastDay,
  id,
  day,
  month,
  time,
  positive,
  level,
  cat,
  rate,
  plan,
  setup,
  reminder,
  billInput,
  entry,
  goal,
  hint,
  override,
  ledger,
  validateLedger,
}
