const { define, int, link, part, text } = require('./fields')
const { parts } = require('../../../Frontend/src/domain/counted.js')
const { kinds, longestReview, longestWords } = require('../../../Frontend/src/domain/stopped.js')

/** A person who can sign in. Their money is in a ledger, never here. */
const schema = define({
  name: text(60, { required: true }),
  email: text(120, { required: true, lowercase: true }),
  /** Ten digits. Codes for a forgotten password only go here on a server that cannot send emails. */
  phone: text(20, { default: '' }),
  /** Who may do what is written down in Frontend/src/domain/people.js. */
  role: { type: String, enum: ['Super admin', 'Member'], required: true },
  tint: text(20, { required: true }),
  /** Argon2id. Left out of every read that does not ask for it. */
  password: text(300, { select: false }),
  /** From before there were suspended accounts. It is always true now, see `stopped`. */
  on: { type: Boolean, required: true },
  /** Nobody can use the account for a while. What that means is written down in Frontend/src/domain/stopped.js. */
  stopped: part({
    kind: { type: String, enum: kinds, required: true },
    since: { type: Date, required: true },
    /** The day on which a suspended account is open again by itself. */
    until: text(10),
    /** Why, in words that the person reads. */
    words: text(longestWords),
    /** What the person wrote, once. */
    review: part({ text: text(longestReview, { required: true }), at: { type: Date, required: true } }),
  }),
  /** Has never chosen a password of their own, so nobody has used this account yet. */
  invited: { type: Boolean, required: true },
  /** Someone else chose the password. It only opens the page to choose another one. */
  temporary: Boolean,
  /** Whether the owner of the address has confirmed it, or agreed to it. Codes only go to such ones. */
  verified: { type: Boolean, required: true },
  /** Another address that the super admin entered. It waits for the owner, see services/moving.js. */
  moving: part({
    email: text(120, { required: true, lowercase: true }),
    /** When the account was last used after that. */
    since: { type: Date, required: true },
    by: link(),
  }),
  /** When the account was deleted. It is erased for good 30 days later. */
  removed: Date,
  /** Goes up when the password or access changes, which ends every session made before. */
  epoch: int(0, undefined, { required: true }),
  revision: int(1, undefined, { required: true }),
  /** The Home page, the same on every device. */
  prefs: {
    chart: { type: String, enum: ['Pace', 'Priority', 'Money flow'] },
    dayFirst: Boolean,
    showDay: Boolean,
    showInsights: Boolean,
    /** Whether reports about crashes may be sent. They are, until somebody switches them off. */
    reports: Boolean,
    /** Whether it may be counted which parts they use. It is not, until somebody says yes. */
    counted: Boolean,
  },
  /** The last day on which they used the app, and each of its parts. Never what for. See services/counting.js. */
  seen: text(10),
  used: part(Object.fromEntries(parts.map(({ id }) => [id, text(10)]))),
  /** How the assistant may help. Sending anything to the AI service is off until the person turns it on. */
  assistant: {
    on: Boolean,
    cloud: Boolean,
    /** When they agreed to that, and to which wording. */
    agreed: Date,
    terms: Number,
    automatic: Boolean,
    history: Boolean,
    suggest: Boolean,
    observe: Boolean,
    repeats: Boolean,
  },
})
// Signing in, and one account for each address.
schema.index({ email: 1 }, { unique: true })
// The database itself keeps a second super admin out.
schema.index({ role: 1 }, { unique: true, partialFilterExpression: { role: 'Super admin' } })
// The cleaner's lists: accounts to erase, suspensions that end, and addresses that wait.
schema.index({ removed: 1 }, { partialFilterExpression: { removed: { $exists: true } } })
schema.index({ 'stopped.until': 1 }, { partialFilterExpression: { 'stopped.until': { $exists: true } } })
schema.index({ 'moving.since': 1 }, { partialFilterExpression: { 'moving.since': { $exists: true } } })

module.exports = { name: 'User', collection: 'users', schema }
