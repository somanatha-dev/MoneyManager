// Every collection in the database. The key is the name the code uses: store.entries, store.users.
module.exports = {
  users: require('./User'),
  sessions: require('./Session'),
  tokens: require('./Token'),
  audit: require('./AuditEvent'),
  locks: require('./Lock'),
  ledgers: require('./Ledger'),
  entries: require('./Entry'),
  categories: require('./Category'),
  bills: require('./Bill'),
  reviews: require('./Review'),
  removals: require('./Removal'),
  operations: require('./Operation'),
}
