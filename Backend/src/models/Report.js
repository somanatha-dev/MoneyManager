const { define, int, link, text, expireAt } = require('./fields')

/** One mistake in somebody's app, however often it happened. It never holds amounts, or anything from a ledger. */
const schema = define({
  /** Whose app it was. Missing for the server's own mistakes when nobody was signed in, or did not want to be named. */
  user: link({ required: false }),
  source: { type: String, enum: ['phone', 'website', 'server'], required: true },
  /** After a crash the person saw an error page. An error happened behind their back. */
  kind: { type: String, enum: ['crash', 'error'], required: true },
  /** The same for the same mistake, so that it is counted and not repeated. */
  print: text(43, { required: true }),
  count: int(1, undefined, { required: true }),
  first: { type: Date, required: true },
  last: { type: Date, required: true },
  /** Known words only, see Frontend/src/domain/report.js. */
  what: text(200, { required: true }),
  place: [text(200)],
  /** "Reports, entry", or for the server "PATCH /entries/:id". */
  screen: text(80, { default: '' }),
  /** "2.0.0 (12)", "Android 17" and "Google Pixel 8". */
  app: text(40, { default: '' }),
  system: text(40, { default: '' }),
  device: text(40, { default: '' }),
  /** What the person wrote about it, without numbers. */
  note: text(500, { default: '' }),
  /** One that was solved and comes back is new again. */
  state: { type: String, enum: ['new', 'seen', 'solved'], required: true },
  expires: { type: Date, required: true },
})
schema.index({ user: 1, print: 1 }, { unique: true })
expireAt(schema, 'expires')

module.exports = { name: 'Report', collection: 'reports', schema }
