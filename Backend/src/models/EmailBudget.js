const { define, part, text } = require('./fields')

/** The emails of the last 24 hours, for everybody together. Only when each was sent, never to whom or what it said. */
const schema = define({
  _id: text(20),
  sent: [part({ id: text(40, { required: true }), at: { type: Date, required: true } })],
})

module.exports = { name: 'EmailBudget', collection: 'emailbudget', schema }
