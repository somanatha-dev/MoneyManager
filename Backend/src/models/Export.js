const { define, link, part, text } = require('./fields')

/** For which times somebody had a report made lately, to count two a week. The files themselves are never kept. */
const schema = define({
  /** The person. */
  _id: link(),
  made: [
    part({
      id: text(40, { required: true }),
      from: text(10, { required: true }),
      to: text(10, { required: true }),
      at: { type: Date, required: true },
    }),
  ],
})

module.exports = { name: 'Export', collection: 'exports', schema }
