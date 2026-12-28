const { define, int } = require('./fields')

/** One document that every change of administrators touches, so that two of them cannot overlap. */
const schema = define({ _id: String, rev: int(0) })

module.exports = { name: 'Lock', collection: 'locks', schema }
