const { define, link, text } = require('./fields')

/** An observation someone does not want to see again. */
const schema = define({
  owner: link(),
  ledger: link(),
  key: text(120, { required: true }),
  at: { type: Date, required: true },
})
schema.index({ ledger: 1, owner: 1, key: 1 }, { unique: true })

module.exports = { name: 'Dismissal', collection: 'dismissals', schema }
