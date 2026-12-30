const { define, link } = require('./fields')

/** One of the ten codes on paper that open the account of the super admin without an email. Each works once and is then deleted. */
const schema = define({
  /** The SHA-256 of the code. It has 80 random bits, so nobody can find it by trying. */
  _id: Buffer,
  user: link(),
  made: { type: Date, required: true },
})
schema.index({ user: 1 })

module.exports = { name: 'RecoveryCode', collection: 'recoverycodes', schema }
