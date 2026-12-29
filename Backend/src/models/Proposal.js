const { define, int, link, text, expireAt } = require('./fields')
const { Mixed } = require('mongoose').Schema.Types

/** Something the assistant prepared and nobody has saved yet. It can be saved once, by its owner, for a day. */
const schema = define({
  owner: link(),
  ledger: link(),
  conversation: link({ required: false }),
  kind: { type: String, enum: ['entries', 'bills', 'goal', 'budget', 'setup', 'hint'], required: true },
  /** What the form starts with. What is saved is what the person confirmed, checked again. */
  draft: Mixed,
  revision: int(0, undefined, { required: true }),
  state: { type: String, enum: ['open', 'done', 'cancelled'], required: true },
  /** The save it became, so that undoing it opens the proposal again. */
  operation: text(100),
  until: { type: Date, required: true },
  /** Without a chat to belong to, it is removed when it can no longer be used. */
  expires: Date,
})
schema.index({ ledger: 1, conversation: 1 })
expireAt(schema, 'expires')

module.exports = { name: 'Proposal', collection: 'proposals', schema }
