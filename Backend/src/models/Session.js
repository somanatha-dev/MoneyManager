const { define, int, link, text, expireAt } = require('./fields')

/** One signed-in browser or phone. The secret itself is never stored, only its SHA-256. */
const schema = define({
  _id: Buffer,
  user: link(),
  epoch: int(0, undefined, { required: true }),
  channel: { type: String, enum: ['web', 'native'], required: true },
  created: { type: Date, required: true },
  expires: { type: Date, required: true },
  /** Which phone or browser it is. Sessions from before version 2 get one when somebody looks at the list. */
  device: link({ required: false }),
  /** The last use, to the hour, and the version of the phone app at that time. */
  seen: Date,
  app: text(40),
  /** When the password was typed again, before something important. */
  confirmed: Date,
})
// Signing a person out everywhere.
schema.index({ user: 1 })
expireAt(schema, 'expires')

module.exports = { name: 'Session', collection: 'sessions', schema }
