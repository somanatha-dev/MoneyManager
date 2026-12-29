// Turns the ledger the apps use into documents, and back. Nothing else knows how a value is stored.
const { shift } = require('../../../Frontend/src/domain/model.js')

// The apps speak of a day and a time in India, which has had no clock changes since 1945.
const india = 19800000
const instant = (date, time = '00:00') => new Date(Date.parse(date + 'T' + time + ':00Z') - india)
const day = (text) => (text ? new Date(text + 'T00:00:00Z') : undefined)
const month = (text) => (text ? day(text.slice(0, 7) + '-01') : undefined)
const dayText = (date) => date?.toISOString().slice(0, 10)
const monthText = (date) => date?.toISOString().slice(0, 7)
/** Everything entered from one day up to and including another. */
const between = (from, to = from) => ({ at: { $gte: instant(from), $lt: instant(shift(to, 1)) } })

/** What a record looks like once it is saved, without reading it back. */
const echo = ({ store, show }, x) => show(store(x))
const paise = (value) => (value == null ? undefined : BigInt(value))
/** Leaves out what is empty, so that a missing value takes no room and stays out of partial indexes. */
function filled(fields) {
  const kept = {}
  for (const [key, value] of Object.entries(fields)) if (value != null && value !== '') kept[key] = value
  return kept
}

const entry = {
  store: (x) =>
    filled({
      id: x.id,
      type: x.type,
      amount: paise(x.amount),
      at: instant(x.date, x.time),
      note: x.note,
      cat: x.cat,
      level: x.level,
      fixed: x.fixed,
      due: day(x.due),
      loan: x.loan,
      salaryMonth: x.type === 'salary' ? month(x.date) : undefined,
      bill: x.bill && filled({ ...x.bill, original: day(x.bill.original), due: day(x.bill.due) }),
    }),
  show({ id, type, amount, at, note = '', cat, level, fixed, loan, due, bill }) {
    const local = new Date(at.getTime() + india).toISOString()
    const row = {
      id,
      type,
      amount: Number(amount),
      date: local.slice(0, 10),
      time: local.slice(11, 16),
      note,
    }
    if (cat) row.cat = cat
    if (level != null) row.level = level
    if (fixed != null) row.fixed = fixed
    if (loan) row.loan = loan
    if (due) row.due = dayText(due)
    if (bill) row.bill = filled({ ...bill, original: dayText(bill.original), due: dayText(bill.due) })
    return row
  },
}

const category = {
  store: (x) => filled({ ...x, key: x.name.toLowerCase() }),
  show({ id, name, level, icon, tint, fixed, archived, pinned }) {
    const cat = { id, name, level }
    for (const [key, value] of Object.entries({ icon, tint, fixed, archived, pinned }))
      if (value != null) cat[key] = value
    return cat
  },
}

const bill = {
  store: ({ changes, ...x }) => ({
    ...filled({ ...x, start: day(x.start), end: day(x.end), amount: paise(x.amount) }),
    changes: Object.entries(changes)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([original, { due, amount, skip, dismissed }]) =>
        filled({ original: day(original), due: day(due), amount: paise(amount), skip, dismissed })
      ),
  }),
  show({ _id, ledger, rev, changes = [], ...x }) {
    const overrides = changes.map(({ original, due, amount, ...change }) => {
      if (due) change.due = dayText(due)
      if (amount != null) change.amount = Number(amount)
      return [dayText(original), change]
    })
    return {
      ...x,
      // The schedule rules tell "no value" from "missing" for these three.
      interval: x.interval ?? null,
      amount: x.amount == null ? null : Number(x.amount),
      lead: x.lead ?? null,
      start: dayText(x.start) || '',
      ...(x.end ? { end: dayText(x.end) } : {}),
      changes: Object.fromEntries(overrides),
    }
  },
}

const goal = {
  store: (x) =>
    filled({
      ...x,
      target: paise(x.target),
      monthly: paise(x.monthly),
      saved: paise(x.saved),
      last: month(x.last),
    }),
  show({ id, name, target, monthly, saved, last, done }) {
    const goal = { id, name, target: Number(target), monthly: Number(monthly), saved: Number(saved) }
    if (last) goal.last = monthText(last)
    if (done != null) goal.done = done
    return goal
  },
}

const hint = {
  store: ({ id, words, cat }) => ({ id, words, cat }),
  show: ({ id, words, cat }) => ({ id, words, cat }),
}

/** The lists in a ledger: what the apps call each one, and the collection that holds it. */
const lists = {
  rows: { name: 'entries', ...entry },
  cats: { name: 'categories', ...category },
  bills: { name: 'bills', ...bill },
  goals: { name: 'goals', ...goal },
  hints: { name: 'hints', ...hint },
}

const settings = {
  store: (x) => ({
    start: day(x.start),
    opening: paise(x.opening),
    included: month(x.included) ?? null,
    reminder: x.reminder,
    enabled: x.enabled,
    rates: x.rates.map((r) => ({ ...r, since: month(r.since), salary: paise(r.salary) })),
    plans: x.plans.map((p) =>
      filled({ ...p, since: month(p.since), budget: paise(p.budget), fixed: paise(p.fixed) })
    ),
  }),
  show: (x) => ({
    version: 2,
    start: dayText(x.start),
    opening: Number(x.opening),
    included: monthText(x.included) ?? null,
    reminder: x.reminder,
    enabled: x.enabled,
    rates: x.rates.map((r) => ({ ...r, since: monthText(r.since), salary: Number(r.salary) })),
    plans: x.plans.map((p) => ({
      ...p,
      since: monthText(p.since),
      budget: p.budget == null ? null : Number(p.budget),
      fixed: Number(p.fixed ?? 0),
    })),
  }),
}

/** A month of checked days as one number: the 1st is the lowest bit, the 31st the highest. */
const checked = {
  store: (dates) => dates.reduce((bits, date) => bits | (1 << (Number(date.slice(8)) - 1)), 0),
  show(review) {
    const dates = []
    for (let n = 1; n <= 31; n++)
      if (review.days & (1 << (n - 1))) dates.push(monthText(review.month) + '-' + String(n).padStart(2, '0'))
    return dates
  },
}
const reviewed = (reviews) =>
  Object.fromEntries(reviews.flatMap((review) => checked.show(review).map((date) => [date, true])))

module.exports = { between, checked, day, echo, lists, month, monthText, reviewed, settings }
