const { define, int, text } = require('./fields')

/** A person who can sign in. Their money is in a ledger, never here. */
const schema = define({
  name: text(60, { required: true }),
  email: text(120, { required: true, lowercase: true }),
  phone: text(20, { default: '' }),
  role: { type: String, enum: ['Admin', 'Member'], required: true },
  tint: text(20, { required: true }),
  /** Argon2id. Left out of every read that does not ask for it. */
  password: text(300, { select: false }),
  on: { type: Boolean, required: true },
  invited: { type: Boolean, required: true },
  verified: { type: Boolean, required: true },
  /** Goes up when the password or access changes, which ends every session made before. */
  epoch: int(0, undefined, { required: true }),
  revision: int(1, undefined, { required: true }),
  /** The Home page, the same on every device. */
  prefs: {
    chart: { type: String, enum: ['Pace', 'Priority', 'Money flow'] },
    dayFirst: Boolean,
    showDay: Boolean,
    showInsights: Boolean,
  },
})
// Signing in, and one account for each address.
schema.index({ email: 1 }, { unique: true })

module.exports = { name: 'User', collection: 'users', schema }
