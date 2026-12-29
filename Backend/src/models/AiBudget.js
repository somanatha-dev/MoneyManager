const { define, part, int, text } = require('./fields')

/**
 * How much of the free AI allowance is used. One small document for the whole app, so that every limit is
 * checked and counted in a single write. It holds numbers, never a question or an answer.
 */
const schema = define({
  _id: text(20),
  rev: int(0, undefined, { required: true }),
  /** Switched off with "npm run ai off", without a restart. */
  off: Boolean,
  /** Every attempt of the last 24 hours, also those that failed. */
  calls: [
    part({
      id: text(40, { required: true }),
      at: { type: Date, required: true },
      model: text(40, { required: true }),
      /** Reserved before sending. Replaced by what Groq reports afterwards. */
      tokens: int(0, undefined, { required: true }),
      /** Something the app asked by itself. */
      automatic: Boolean,
    }),
  ],
  /** Models that have to rest, and why. */
  resting: [
    part({
      model: text(40, { required: true }),
      until: { type: Date, required: true },
      reason: text(20, { required: true }),
    }),
  ],
  /** What Groq said is left. Requests are for a day and tokens for a minute. */
  left: [
    part({
      model: text(40, { required: true }),
      requests: int(0),
      requestsReset: Date,
      tokens: int(0),
      tokensReset: Date,
    }),
  ],
})

module.exports = { name: 'AiBudget', collection: 'aibudget', schema }
