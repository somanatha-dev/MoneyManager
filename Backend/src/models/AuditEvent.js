const { define, link, text, expireAt } = require('./fields')

/** Who changed whose access. It holds no amounts, notes or secrets, and is kept for a year. */
const schema = define({
  actor: link(),
  /** Missing where it was about everybody. */
  target: link({ required: false }),
  action: text(40, { required: true }),
  /** What exactly, in the words of that day, such as "AI: off until 9 January". */
  detail: text(400),
  at: { type: Date, required: true },
})
expireAt(schema, 'at', 365 * 86400)
// What happened to one account.
schema.index({ target: 1, at: -1 })

module.exports = { name: 'AuditEvent', collection: 'audit', schema }
