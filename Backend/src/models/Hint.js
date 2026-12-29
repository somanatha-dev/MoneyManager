const { define, changedIn, link, publicId, text } = require('./fields')

/** The category someone asked to remember for a description, such as "whey protein". Nothing is ever guessed here. */
const schema = define({
  ledger: link(),
  id: publicId({ required: true }),
  rev: changedIn,
  words: text(60, { required: true }),
  cat: publicId({ required: true }),
})
schema.index({ ledger: 1, id: 1 }, { unique: true })
// One category for each description.
schema.index({ ledger: 1, words: 1 }, { unique: true })

module.exports = { name: 'Hint', collection: 'hints', schema }
