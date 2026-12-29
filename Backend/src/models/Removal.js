const { define, changedIn, link, publicId, expireAt } = require('./fields')

/** How many days a device can be away and still catch up. After that it reads the whole ledger again. */
const kept = 90

/** Tells other devices what was deleted. The deleted record itself is gone. */
const schema = define({
  ledger: link(),
  rev: changedIn,
  kind: { type: String, enum: ['rows', 'cats', 'bills', 'goals', 'hints'], required: true },
  id: publicId({ required: true }),
  at: { type: Date, required: true },
})
schema.index({ ledger: 1, rev: 1 })
expireAt(schema, 'at', kept * 86400)

module.exports = { name: 'Removal', collection: 'removals', schema, kept }
