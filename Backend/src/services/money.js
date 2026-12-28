// Every change to a ledger. Each says what it accepts, what it has to read, and what it does.
// The maths is the website's own, from Frontend/src/domain.
const { Types } = require('mongoose')
const { check, fail, randomUUID } = require('../middlewares/access')
const {
  z,
  id,
  strict,
  day,
  time,
  positive,
  level,
  cat,
  entry,
  rate,
  plan,
  setup,
  reminder,
  billInput,
  override,
} = require('./validation')
const { between, month } = require('../db/shape')
const { changeEntry, fresh, shift, upsert } = require('../../../Frontend/src/domain/model.js')
const {
  rule,
  unpaid,
  amend,
  retire,
  successor,
  recordBill,
  likelyMatches,
} = require('../../../Frontend/src/domain/bills.js')
const { migrateLedger } = require('../../../Frontend/src/domain/storage.js')

const pick = (list, key) => {
  const item = list.find((x) => x.id === key)
  check(item, 'Record unavailable.', 404, 'NOT_FOUND')
  return item
}
/** The money rules explain what is wrong in words meant for the person. */
function domain(fn) {
  try {
    return fn()
  } catch (error) {
    if (error.constructor !== Error) throw error
    fail(409, 'LEDGER_CONFLICT', error.message)
  }
}
const nothing = strict({})

// ---- Plan and settings

const planning = strict({ opening: setup.optional(), rate: rate.optional(), plan: plan.optional() })
function changePlan(db, { opening, rate, plan }) {
  const next = { ...db, ...opening }
  if (rate) next.rates = upsert(db.rates, rate)
  if (plan) next.plans = upsert(db.plans, plan)
  return next
}
const startLedger = {
  input: planning,
  run: (_, input, { today }) =>
    changePlan(migrateLedger(fresh(today)), { opening: { start: today, opening: 0 }, ...input }),
}
const editPlan = {
  input: planning.refine((input) => Object.keys(input).length, 'Nothing to change.'),
  // A new first day may not leave entries before it, and opening cash may not repeat a salary.
  async read(find, { opening }) {
    if (!opening) return {}
    const { included } = opening
    const [first, salary] = await Promise.all([
      find.earliest(),
      included ? find.rows({ salaryMonth: month(included) }) : [],
    ])
    return { rows: [...first, ...salary] }
  },
  run: changePlan,
}
const setReminder = { input: reminder, run: (db, input) => ({ ...db, ...input }) }
const checkDay = {
  read: async (find, _, { date }) => ({ reviewed: await find.reviewed(day.parse(date)) }),
  run(db, _, { params: { date }, today }) {
    check(date <= today && date >= db.start, 'Check the day to review.')
    return { ...db, reviewed: { ...db.reviewed, [date]: true } }
  },
}

// ---- Categories

const addCategory = {
  input: cat.partial({ id: true }),
  run: (db, input) => ({ ...db, cats: [...db.cats, { id: randomUUID(), ...input }] }),
}
const editCategory = {
  input: cat.omit({ id: true }).partial(),
  run(db, input, { params }) {
    pick(db.cats, params.id)
    return { ...db, cats: db.cats.map((x) => (x.id === params.id ? { ...x, ...input } : x)) }
  },
}

// ---- Entries

const entryInput = entry.extend({ newCategory: cat.optional(), allowDuplicate: z.boolean().optional() })
/** The entry itself, everything about its loan, the salary of its month, and look-alikes on the same day. */
async function aroundEntry(find, input, { id: key }) {
  const [old] = key ? await find.rows({ id: key }) : []
  check(!key || old, 'Record unavailable.', 404, 'NOT_FOUND')
  const row = { ...old, ...input }
  const loans = [...new Set([old?.loan, input.loan].filter(Boolean))]
  const filters = loans.flatMap((loan) => [{ id: loan }, { loan }])
  if (old?.type === 'borrow') filters.push({ loan: key })
  if (row.type === 'salary') filters.push({ salaryMonth: month(row.date) })
  const alike = Object.keys(input).length && !input.allowDuplicate && row.type !== 'salary'
  const [family, twins, reviewed] = await Promise.all([
    find.rows(...filters),
    alike ? find.rows({ type: row.type, amount: row.amount, ...between(row.date) }) : [],
    find.reviewed(old?.date, row.date),
  ])
  return { rows: old ? [old, ...family] : family, twins, reviewed }
}
const isTwin = (a, b) =>
  a.id !== b.id && (a.type === 'expense' ? a.cat === b.cat : a.note === b.note && a.loan === b.loan)

/** An app may make a new category together with the first expense in it. */
function withCategory(db, category, chosen) {
  if (!category) return db
  check(category.id === chosen && !category.archived)
  return addCategory.run(db, category)
}
function saveEntry(db, { newCategory, allowDuplicate, ...input }, { params, twins }) {
  const old = params.id && pick(db.rows, params.id)
  db = withCategory(db, newCategory, input.cat)
  const base = old && (!input.type || input.type === old.type) ? old : {}
  const row = { ...base, ...input, id: params.id || input.id || String(new Types.ObjectId()) }
  if (row.type === 'expense') {
    const category = pick(db.cats, row.cat)
    check(!category.archived || old?.cat === category.id, 'Choose an active category.')
    row.level ??= category.level
    row.fixed ??= !!category.fixed
  }
  if (!allowDuplicate && twins.some((twin) => isTwin(row, twin)))
    fail(409, 'POSSIBLE_DUPLICATE', 'This looks like an existing entry. Review before saving again.')
  return domain(() => changeEntry(db, row))
}
const addEntry = {
  input: entryInput.extend({ id: id.optional() }),
  read: aroundEntry,
  run(db, input, context) {
    check(!input.id || !db.rows.some((row) => row.id === input.id), 'This entry is already saved.', 409)
    return saveEntry(db, input, context)
  },
}
const editEntry = { input: entryInput.partial(), read: aroundEntry, run: saveEntry }
const deleteEntry = {
  read: aroundEntry,
  run: (db, _, { params }) => domain(() => changeEntry(db, pick(db.rows, params.id), true)),
}

// ---- Bills

const addBill = {
  input: billInput.extend({ id: id.optional() }),
  run(db, input) {
    const bill = { ...rule(), ...input }
    return { ...db, bills: [...db.bills, { ...bill, group: bill.id }] }
  },
}
/** The bill that takes over is the last one. An app may already have named it. */
const named = (db, id) => (id ? { ...db, bills: db.bills.with(-1, { ...db.bills.at(-1), id }) } : db)
/** Every payment of the bill, also under its earlier schedules. */
async function aroundBill(find, _, { id: key }) {
  const { group } = pick(await find.bills(), key)
  return { rows: await find.rows({ 'bill.group': group }) }
}
function occurrence(db, bill, original, today) {
  const item = unpaid(db, today).find((x) => x.b.id === bill.id && x.original === original)
  check(item, 'Bill already paid, skipped or changed.', 409, 'OCCURRENCE_CHANGED')
  return item
}
/** A change to a schedule that has not ended. */
const onSchedule = (input, run) => ({
  input,
  read: aroundBill,
  run(db, input, { params, today }) {
    const bill = pick(db.bills, params.id)
    check(bill.status !== 'ended', 'This series has ended.', 409)
    return run(db, bill, input, today)
  },
})
const editDate = {
  input: override.refine((patch) => Object.keys(patch).length, 'Nothing to change.'),
  read: aroundBill,
  run: (db, patch, { params, today }) =>
    amend(db, occurrence(db, pick(db.bills, params.id), params.original, today), patch),
}
const reviseBill = onSchedule(
  strict({ id: id.optional(), cutoff: day.optional(), details: billInput }),
  (db, bill, { id, cutoff, details }, today) => {
    if (cutoff) occurrence(db, bill, cutoff, today)
    return named(successor(db, bill, today, details, cutoff), id)
  }
)
const pauseBill = onSchedule(nothing, (db, bill, _, today) => {
  check(bill.status === 'active', 'Already paused.', 409)
  return retire(db, bill, today, 'paused')
})
const resumeBill = onSchedule(
  strict({ id: id.optional(), start: day.or(z.literal('')), anchor: z.int().min(1).max(31).nullish() }),
  (db, bill, { id, ...patch }, today) => {
    check(
      bill.status === 'paused' && (bill.interval === null || patch.start >= today),
      'Check the restart date.'
    )
    return named(successor(db, bill, today, patch), id)
  }
)
const endBill = onSchedule(nothing, (db, bill, _, today) => retire(db, bill, today, 'ended'))

const payment = strict({
  id: id.optional(),
  original: day.optional(),
  existingEntryId: id.optional(),
  amount: positive.optional(),
  date: day.optional(),
  time: time.optional(),
  cat: id.or(z.literal('')).optional(),
  newCategory: cat.optional(),
  level: level.optional(),
  separate: z.boolean().optional(),
})
const payBill = {
  input: payment,
  /** Also the expense to link, or the ones this payment may already be saved as. */
  async read(find, { existingEntryId, date }, params) {
    const week = date && {
      type: 'expense',
      'bill.key': { $exists: false },
      ...between(shift(date, -7), shift(date, 7)),
    }
    const [{ rows }, others] = await Promise.all([
      aroundBill(find, null, params),
      find.rows(...(existingEntryId ? [{ id: existingEntryId }] : week ? [week] : [])),
    ])
    const linked = existingEntryId && others[0]?.date
    return { rows: [...rows, ...others], reviewed: await find.reviewed(linked || date) }
  },
  run(db, input, { params, today }) {
    const bill = pick(db.bills, params.id)
    const { original, existingEntryId, separate, newCategory, ...paid } = input
    const refill = bill.interval === null
    check(refill ? !original : !!original, 'Check the original date.')
    const item = refill ? { b: bill } : occurrence(db, bill, original, today)
    if (existingEntryId) {
      check(
        !Object.keys(paid).length && !separate && !newCategory,
        'Link the original expense without changing it.'
      )
      pick(db.rows, existingEntryId)
      return domain(() => recordBill(db, item, {}, today, existingEntryId))
    }
    const { id, amount, date, time = '00:00', cat, level = bill.level } = paid
    check(amount && date, 'Amount and payment date required.')
    if (!separate && likelyMatches(db, item, amount, date).length)
      fail(409, 'MATCH_FOUND', 'Link an existing expense or confirm a separate payment.')
    db = withCategory(db, newCategory, cat)
    return domain(() =>
      recordBill(db, item, { ...(id && { id }), amount, date, time, cat: cat || bill.cat, level }, today)
    )
  },
}

module.exports = {
  startLedger,
  /** Method and path of each request, with the change it makes. */
  rules: {
    'post /entries': addEntry,
    'patch /entries/:id': editEntry,
    'delete /entries/:id': deleteEntry,
    'post /categories': addCategory,
    'patch /categories/:id': editCategory,
    'patch /plan': editPlan,
    'put /reviews/:date': checkDay,
    'put /settings/reminder': setReminder,
    'post /bills': addBill,
    'patch /bills/:id/occurrences/:original': editDate,
    'post /bills/:id/revisions': reviseBill,
    'post /bills/:id/pause': pauseBill,
    'post /bills/:id/resume': resumeBill,
    'post /bills/:id/end': endBill,
    'post /bills/:id/payments': payBill,
  },
}
