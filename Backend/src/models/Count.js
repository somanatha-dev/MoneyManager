const { define, int, part, text, expireAt } = require('./fields')
const { numbers } = require('../../../Frontend/src/domain/rules.js')
const { speeds } = require('../../../Frontend/src/domain/overview.js')

const each = (ids) => part(Object.fromEntries(ids.map((id) => [id, int(0)])))

/** The totals of one day, for the super admin page. There is nobody's name in it, and no money. */
const schema = define({
  /** The day in India. */
  _id: text(10),
  /** How many people used the app on this day, in the 7 days up to it and in the 28. */
  active: int(0),
  week: int(0),
  month: int(0),
  /** How many accounts there were. */
  people: int(0),
  /** How many people used up their own number on this day, and whether everybody together did. */
  reached: each(Object.keys(numbers)),
  full: each(Object.keys(numbers)),
  /** Wrong passwords and codes, and requests that were stopped because there were too many. */
  refused: int(0),
  braked: int(0),
  /** Requests that went wrong here, and reports that came in. */
  failed: int(0),
  broke: each(['crash', 'error']),
  /** How long the answers took. */
  speed: each(speeds.map(({ id }) => id)),
  expires: { type: Date, required: true },
})
expireAt(schema, 'expires')

module.exports = { name: 'Count', collection: 'counts', schema }
