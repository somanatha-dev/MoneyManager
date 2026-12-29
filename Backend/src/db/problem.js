/** Something the owner of the server can fix. Only these words are shown: others could hold the database address. */
const problem = (message) => Object.assign(Error(message), { public: true })

module.exports = { problem }
