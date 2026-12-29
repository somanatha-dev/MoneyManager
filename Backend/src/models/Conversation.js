const { define, int, link, text } = require('./fields')
const { Mixed } = require('mongoose').Schema.Types

/** One chat with the assistant. It belongs to a person and one of their ledgers. Nobody else can read it. */
const schema = define({
  owner: link(),
  ledger: link(),
  title: text(80, { required: true }),
  /** What the chat is about now: the topic, period, categories and limits. Never entries or totals. */
  scope: Mixed,
  turns: int(0, undefined, { required: true }),
  updated: { type: Date, required: true },
})
// The history, newest first, and everything that goes when a ledger goes.
schema.index({ ledger: 1, owner: 1, updated: -1 })

module.exports = { name: 'Conversation', collection: 'conversations', schema }
