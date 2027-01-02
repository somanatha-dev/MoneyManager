const { define, int, part, text } = require('./fields')
const { numbers, switches } = require('../../../Frontend/src/domain/rules.js')

/** Everything from one list, and each may be missing. */
const each = (ids, type) => part(Object.fromEntries(ids.map((id) => [id, type])))
const off = part({
  /** The day on which it is on again by itself. */
  until: text(10),
})
const ids = Object.keys(numbers)

/**
 * What the super admin switched off or limited: one document for everyone, `all`, and one for each person who has rules of
 * their own. What is not in here is as it was from the start. See services/allowed.js, which is the only one that reads it.
 */
const schema = define({
  /** "all", or the id of a person. */
  _id: text(24),
  revision: int(1, undefined, { required: true }),
  off: each(
    switches.map(({ id }) => id),
    off
  ),
  /** For each account. */
  most: each(ids, int(1)),
  /** For everybody together. Only in the document for everyone. */
  total: each(
    ids.filter((id) => numbers[id].total),
    int(1)
  ),
})

module.exports = { name: 'Rule', collection: 'rules', schema }
