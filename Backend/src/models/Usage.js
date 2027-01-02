const { define, int, link, text, expireAt } = require('./fields')
const { numbers } = require('../../../Frontend/src/domain/rules.js')

/** How often somebody used something that has a limit, on one day. It never says what for. */
const schema = define({
  /** The number, the day, and whose it is: "answers 2027-01-02 65…", or "… all" for everybody together. */
  _id: text(80),
  user: link({ required: false }),
  number: { type: String, enum: Object.keys(numbers), required: true },
  from: text(10, { required: true }),
  used: int(0, undefined, { required: true }),
  expires: { type: Date, required: true },
})
schema.index({ user: 1 })
expireAt(schema, 'expires')

module.exports = { name: 'Usage', collection: 'usage', schema }
