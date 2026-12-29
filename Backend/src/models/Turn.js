const { define, int, link, text, expireAt } = require('./fields')
const { Mixed } = require('mongoose').Schema.Types

/**
 * One question and its answer. The answer says which entries it means, it never holds copies of them.
 * When someone does not keep their chats, only the id and the state are here, for a day, so that a question
 * that arrives twice is not answered twice.
 */
const schema = define({
  owner: link(),
  ledger: link(),
  /** Chosen by the device, once for each question. */
  key: text(100, { required: true }),
  conversation: link({ required: false }),
  state: { type: String, enum: ['running', 'done', 'stopped', 'failed'], required: true },
  at: { type: Date, required: true },
  question: text(1500),
  /** What the question was asked about, for asking it again. */
  before: Mixed,
  answer: Mixed,
  /** The ledger's revision the figures are from. A newer one means the answer is history. */
  revision: int(0),
  useful: Boolean,
  expires: Date,
})
schema.index({ owner: 1, key: 1 }, { unique: true })
// One page of a chat, in order.
schema.index({ conversation: 1, at: 1 })
// What someone asked last, in all their chats.
schema.index({ ledger: 1, owner: 1, at: -1 })
expireAt(schema, 'expires')

module.exports = { name: 'Turn', collection: 'turns', schema }
