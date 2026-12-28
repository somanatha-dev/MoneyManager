const { define, part, changedIn, dayNumber, int, link, money, priority, publicId, text } = require('./fields')

/** One schedule. Changing a bill ends it and starts another in the same group, so history stays true. */
const schema = define({
  ledger: link(),
  id: publicId({ required: true }),
  rev: changedIn,
  group: publicId({ required: true }),
  name: text(160, { required: true }),
  template: int(0, 7, { required: true }),
  status: { type: String, enum: ['active', 'paused', 'ended'], required: true },
  /** Months between dates. 0 is once, and none is a refill without dates. */
  interval: int(0, 120000),
  start: Date,
  end: Date,
  /** Keeps a bill on the 31st after a shorter month. */
  anchor: dayNumber(),
  variable: { type: Boolean, required: true },
  amount: money(),
  level: priority({ required: true }),
  lead: int(0, 365),
  cat: publicId(),
  notes: text(200),
  /** Dates that differ from the schedule. A handful a year, and always read with the bill. */
  changes: [
    part({
      original: { type: Date, required: true },
      due: Date,
      amount: money(),
      skip: Boolean,
      dismissed: Boolean,
    }),
  ],
})
// A person has a few dozen bills at most, so one index finds one bill or all of them.
schema.index({ ledger: 1, id: 1 }, { unique: true })

module.exports = { name: 'Bill', collection: 'bills', schema }
