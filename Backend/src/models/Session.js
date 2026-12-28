const { define, int, link, expireAt } = require('./fields')

/** One signed-in browser or phone. The secret itself is never stored, only its SHA-256. */
const schema = define({
  _id: Buffer,
  user: link(),
  epoch: int(0, undefined, { required: true }),
  channel: { type: String, enum: ['web', 'native'], required: true },
  created: { type: Date, required: true },
  expires: { type: Date, required: true },
})
// Signing a person out everywhere.
schema.index({ user: 1 })
expireAt(schema, 'expires')

module.exports = { name: 'Session', collection: 'sessions', schema }
