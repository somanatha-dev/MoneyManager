const { define, link, text, expireAt } = require('./fields')

/** A link that works once: set up, invite, recover or verify. Only its SHA-256 is stored. */
const schema = define({
  _id: Buffer,
  purpose: { type: String, enum: ['setup', 'invite', 'recover', 'verify'], required: true },
  /** Missing for the very first account, which does not exist yet. */
  user: link({ required: false }),
  email: text(120),
  expires: { type: Date, required: true },
})
// A new link replaces the last one of its kind.
schema.index({ user: 1, purpose: 1 }, { unique: true })
expireAt(schema, 'expires')

module.exports = { name: 'Token', collection: 'tokens', schema }
