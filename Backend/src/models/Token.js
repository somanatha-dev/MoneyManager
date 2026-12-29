const { define, link, text, expireAt } = require('./fields')

/** Works once: a link that confirms an address, or a right code that lets someone choose a new password. Only its SHA-256 is stored. */
const schema = define({
  _id: Buffer,
  purpose: { type: String, enum: ['recover', 'verify'], required: true },
  user: link(),
  email: text(120),
  expires: { type: Date, required: true },
})
// A new one replaces the last one of its kind.
schema.index({ user: 1, purpose: 1 }, { unique: true })
expireAt(schema, 'expires')

module.exports = { name: 'Token', collection: 'tokens', schema }
