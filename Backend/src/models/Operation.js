const { define, int, link, text, expireAt } = require('./fields')
const { Mixed } = require('mongoose').Schema.Types

/**
 * One save, kept for a day. If a phone loses the answer and sends the same save again, this shows it was
 * already done. It also holds what Undo needs to put back.
 */
const schema = define({
  owner: link(),
  /** Chosen by the device, once for each save. */
  key: text(100, { required: true }),
  digest: { type: Buffer, required: true },
  revision: int(1, undefined, { required: true }),
  undo: Mixed,
  /** It swapped the ledger for another, so a device has to read everything again. */
  whole: Boolean,
  expires: { type: Date, required: true },
})
schema.index({ owner: 1, key: 1 }, { unique: true })
expireAt(schema, 'expires')

module.exports = { name: 'Operation', collection: 'operations', schema }
