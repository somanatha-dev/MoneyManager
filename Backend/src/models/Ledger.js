const { define, part, dayNumber, int, link, money } = require('./fields')

/**
 * The head of one person's ledger: its settings, and the revision that every change raises by one.
 * Entries, categories, bills and reviews point here. This stays small because every save writes it.
 *
 * Restoring a backup fills a second ledger first and then swaps the two, so it takes the same time
 * for ten entries as for a hundred thousand, and undoing it swaps them back.
 */
const schema = define({
  owner: link(),
  state: { type: String, enum: ['active', 'staged', 'retired', 'deleting'], required: true },
  revision: int(0, undefined, { required: true }),
  /** The revision that last changed a setting below. */
  settled: int(0, undefined, { required: true }),
  start: { type: Date, required: true },
  opening: money(-999999999999n, { required: true }),
  /** The month whose salary is already part of the opening cash. */
  included: Date,
  reminder: { type: String, match: /^([01]\d|2[0-3]):[0-5]\d$/, required: true },
  enabled: { type: Boolean, required: true },
  // A few changes a year, and always read together with the settings.
  rates: [part({ since: { type: Date, required: true }, salary: money(0n), payday: dayNumber() })],
  plans: [
    part({
      since: { type: Date, required: true },
      budget: money(0n),
      fixed: money(0n),
      fixedDay: dayNumber(),
    }),
  ],
  /** Kept up to date with every save, so that nothing has to count or add up all entries. */
  entries: int(0, undefined, { required: true }),
  turnover: { type: BigInt, required: true },
  /** When a staged or retired ledger is cleaned away. The active one has none. */
  expires: Date,
})
// Finds a person's ledger, and allows only one at a time.
schema.index({ owner: 1 }, { unique: true, partialFilterExpression: { state: 'active' } })
// The cleaner's list. See src/db/cleaner.js.
schema.index({ expires: 1 }, { partialFilterExpression: { expires: { $exists: true } } })

module.exports = { name: 'Ledger', collection: 'ledgers', schema }
