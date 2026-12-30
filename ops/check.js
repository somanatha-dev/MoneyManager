// Whether a restored backup is complete and right, by the app's own rules. It only ever gives numbers: never a name, an
// amount or a note.
const { read } = require('../Backend/src/db/ledger')
const { validateLedger } = require('../Backend/src/services/validation')
const { clock } = require('../Frontend/src/domain/model.js')

/** What the rules have against a ledger. Theirs are fixed sentences. Anything else could hold what somebody typed. */
function complaint(ledger, now) {
  try {
    validateLedger(ledger, now)
  } catch (error) {
    if (error.public) return error.message
    return error.issues ? 'something at ' + error.issues[0].path.join('.') + ' is not allowed.' : error.name
  }
}

/** Reads every ledger the way the server does for its owner, and adds it up again. */
async function checkBackup(store, now = clock()) {
  const problems = []
  const heads = await store.ledgers.find({ state: 'active' }).lean()
  let entries = 0
  for (const { _id, owner, ...head } of heads) {
    const { ledger } = await read(store, owner, now.slice(0, 10))
    const count = ledger.rows.length
    const turnover = ledger.rows.reduce((sum, row) => sum + row.amount, 0)
    entries += count
    const against = [
      !(await store.users.exists({ _id: owner })) && 'its person is missing.',
      count !== head.entries && `it has ${count} entries instead of ${head.entries}.`,
      turnover !== Number(head.turnover) && 'its entries do not add up to its total.',
      complaint(ledger, now),
    ]
    problems.push(...against.filter(Boolean).map((text) => `Ledger ${_id}: ${text}`))
  }
  return { people: await store.users.countDocuments(), ledgers: heads.length, entries, problems }
}

/** What there is suddenly less of than in the last good backup. It can be right, but somebody should know. */
function fewer(last, now) {
  if (!last) return []
  const less = ['people', 'ledgers'].filter((what) => now[what] < last[what])
  // Deleting a few entries is nothing special. Losing half of them is.
  if (now.entries < last.entries / 2) less.push('entries')
  return less.map((what) => `Only ${now[what]} ${what}. There were ${last[what]} in the last backup.`)
}

module.exports = { checkBackup, fewer }
