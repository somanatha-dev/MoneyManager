const { define, changedIn, link, money, publicId, text } = require('./fields')

/** Something to save for. The money put aside stays part of the cash balance, so it never counts twice. */
const schema = define({
  ledger: link(),
  id: publicId({ required: true }),
  rev: changedIn,
  name: text(60, { required: true }),
  target: money(1n, { required: true }),
  monthly: money(1n, { required: true }),
  saved: money(0n, { required: true }),
  /** The month something was last put aside, so that a month is not planned for twice. */
  last: Date,
  done: Boolean,
})
schema.index({ ledger: 1, id: 1 }, { unique: true })

module.exports = { name: 'Goal', collection: 'goals', schema }
