// Field types shared by the schemas, so that the same kind of value is always stored the same way.
const { Schema } = require('mongoose')
const { ObjectId, Int32 } = Schema.Types

const largest = 999999999999n

/** Whole paise as a 64-bit integer. It cannot hold a fraction, so sums never drift. */
const money = (lowest = 1n, options = {}) => ({
  type: BigInt,
  validate: {
    validator: (value) => value == null || (value >= lowest && value <= largest),
    message: 'Outside the range for an amount.',
  },
  ...options,
})
/** A document in another collection. 12 bytes, against 36 for a written id. */
const link = (options = {}) => ({ type: ObjectId, required: true, ...options })
const int = (min, max, options = {}) => ({ type: Int32, min, max, ...options })
const text = (maxlength, options = {}) => ({ type: String, maxlength, ...options })
/** The id a phone or browser knows a record by. It is unique inside one ledger. */
const publicId = (options = {}) => text(100, { match: /^[a-zA-Z0-9_-]+$/, ...options })
/** 0 necessary, 1 moderate, 2 unnecessary. */
const priority = (options = {}) => ({ type: Int32, enum: [0, 1, 2, null], ...options })
/** The day of a month, from 1 to 31. */
const dayNumber = (options = {}) => int(1, 31, options)
/** The ledger's revision that last changed this record. Other devices ask for everything after theirs. */
const changedIn = int(1, undefined, { required: true })

/** `strict: 'throw'` refuses unknown fields instead of dropping them without a word. */
const define = (shape, options = {}) =>
  new Schema(shape, { versionKey: false, id: false, minimize: false, strict: 'throw', ...options })
const part = (shape) => define(shape, { _id: false })

/** Removes each document once the time in this field has passed. */
const expireAt = (schema, field, seconds = 0) => schema.index({ [field]: 1 }, { expireAfterSeconds: seconds })

module.exports = {
  largest,
  money,
  link,
  int,
  text,
  publicId,
  priority,
  dayNumber,
  changedIn,
  define,
  part,
  expireAt,
}
