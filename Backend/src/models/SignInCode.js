const { schema } = require('./Code')

/** The six-digit code for signing in on a new device. It is like the one for a forgotten password, and both can be on their way at once. */
module.exports = { name: 'SignInCode', collection: 'signincodes', schema }
