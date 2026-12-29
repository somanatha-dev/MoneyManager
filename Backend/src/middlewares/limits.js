// How often something may be asked. It is counted inside this process, which is why only one copy of the server may run.
const { rateLimit } = require('express-rate-limit')
const { fail } = require('./access')

/** Counts by address, unless `keyGenerator` says otherwise. Whoever asks too often gets `message`. */
const limiter = ({ message = 'Wait before trying again.', ...options }) =>
  rateLimit({
    standardHeaders: false,
    legacyHeaders: false,
    handler: () => fail(429, 'RATE_LIMIT', message),
    ...options,
  })
/** Many people can share one address, so everyone who is signed in is counted alone. */
const byPerson = (req) => String(req.me._id)

module.exports = { byPerson, limiter }
