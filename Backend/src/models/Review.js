const { define, changedIn, link } = require('./fields')
const { Int32 } = require('mongoose').Schema.Types

/** The days of one month that were checked. 12 small documents a year instead of 365. */
const schema = define({
  ledger: link(),
  /** The first day of the month. */
  month: { type: Date, required: true },
  rev: changedIn,
  /** 31 yes or no answers in one number: bit 1 for the 1st, up to bit 31. See src/db/shape.js. */
  days: { type: Int32, required: true },
})
schema.index({ ledger: 1, month: 1 }, { unique: true })

module.exports = { name: 'Review', collection: 'reviews', schema }
