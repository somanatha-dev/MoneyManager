const { define, int, link, expireAt } = require('./fields')

/** The six-digit code for a forgotten password, one for each person. Only its Argon2id hash is stored. */
const schema = define({
  /** The person. */
  _id: link(),
  hash: { type: String, maxlength: 300, required: true },
  until: { type: Date, required: true },
  /** Guesses so far. After five, only a new code helps. */
  tries: int(0, undefined, { required: true }),
  /** When codes were sent in the last day. Each one costs money, so there is a limit. */
  sent: [Date],
  expires: { type: Date, required: true },
})
expireAt(schema, 'expires')

module.exports = { name: 'Code', collection: 'codes', schema }
