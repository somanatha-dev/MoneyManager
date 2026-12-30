const { define, link, text, expireAt } = require('./fields')

/** One phone or browser that somebody has signed in with. No internet address and no place is ever kept. */
const schema = define({
  user: link(),
  /** What the device proves itself with, as a hash. Version 1 of the phone app has nothing like it. */
  secret: Buffer,
  channel: { type: String, enum: ['web', 'native'], required: true },
  /** "Google Pixel 8" or "Chrome on Windows". Empty when nobody knows. */
  name: text(40, { default: '' }),
  first: { type: Date, required: true },
  /** Until then nobody needs a code to sign in here. Missing where nobody has ever entered one. */
  trustedUntil: Date,
  expires: { type: Date, required: true },
})
schema.index({ user: 1, secret: 1 })
expireAt(schema, 'expires')

module.exports = { name: 'Device', collection: 'devices', schema }
