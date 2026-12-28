const { define, changedIn, link, priority, publicId, text } = require('./fields')

/** What an expense was for. */
const schema = define({
  ledger: link(),
  id: publicId({ required: true }),
  rev: changedIn,
  name: text(160, { required: true }),
  /** The name in small letters, so that "Toys" and "toys" cannot both exist. */
  key: text(320, { required: true }),
  level: priority({ required: true }),
  icon: publicId(),
  tint: publicId(),
  fixed: Boolean,
  archived: Boolean,
  pinned: Boolean,
})
schema.index({ ledger: 1, id: 1 }, { unique: true })
schema.index({ ledger: 1, key: 1 }, { unique: true })

module.exports = { name: 'Category', collection: 'categories', schema }
