const { define, part, changedIn, link, money, priority, publicId, text } = require('./fields')

/** One movement of money. By far the largest collection, so its fields and indexes are the smallest. */
const schema = define({
  ledger: link(),
  id: publicId({ required: true }),
  rev: changedIn,
  type: {
    type: String,
    enum: ['expense', 'income', 'salary', 'invest', 'borrow', 'repay'],
    required: true,
  },
  amount: money(1n, { required: true }),
  /** The exact moment. The apps show it as a date and a time in India. */
  at: { type: Date, required: true },
  note: text(1000),
  // Expenses
  cat: publicId(),
  level: priority(),
  fixed: Boolean,
  /** The bill this paid. */
  bill: {
    type: part({
      series: publicId({ required: true }),
      group: publicId({ required: true }),
      key: text(210, { required: true }),
      name: text(160, { required: true }),
      original: Date,
      due: Date,
    }),
    default: undefined,
  },
  // Borrowing and repayments
  due: Date,
  loan: publicId(),
  /** The first day of the month a salary counts for. Only salaries have it. */
  salaryMonth: Date,
})
const only = (field) => ({ partialFilterExpression: { [field]: { $exists: true } } })
// Opening, changing or deleting one entry.
schema.index({ ledger: 1, id: 1 }, { unique: true })
// Reading everything, or only what changed since a device last asked, already in order.
schema.index({ ledger: 1, rev: 1, _id: 1 })
// A day or a week: duplicates, likely bill payments, and the earliest entry.
schema.index({ ledger: 1, at: 1 })
// Everyone who lent money, because their names never leave the server. Only the few entries that borrow are in it.
schema.index({ ledger: 1, type: 1 }, { partialFilterExpression: { type: 'borrow' } })
// The next three hold only the few entries that have the field.
schema.index({ ledger: 1, loan: 1 }, only('loan'))
// One salary a month.
schema.index({ ledger: 1, salaryMonth: 1 }, { unique: true, ...only('salaryMonth') })
// One payment for each bill date, and all payments of a bill.
schema.index({ ledger: 1, 'bill.group': 1, 'bill.key': 1 }, { unique: true, ...only('bill.group') })

module.exports = { name: 'Entry', collection: 'entries', schema, rules: { amount: { $gt: 0 } } }
