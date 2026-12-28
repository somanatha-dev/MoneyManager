const { lists } = require('./shape')
const contents = [...Object.values(lists).map((list) => list.name), 'reviews', 'removals']

/** Deletes ledgers that were replaced, or staged and never confirmed, once their time is up. */
async function clean(s) {
  for (;;) {
    // Taking it first means nobody can bring it back halfway. If this stops, the next run carries on.
    const ledger = await s.ledgers
      .findOneAndUpdate(
        { expires: { $lt: new Date() }, state: { $ne: 'active' } },
        { $set: { state: 'deleting' } },
        { projection: { _id: 1 } }
      )
      .lean()
    if (!ledger) return
    for (const name of contents) await s[name].deleteMany({ ledger: ledger._id })
    await s.ledgers.deleteOne({ _id: ledger._id })
  }
}

/** Cleans now and every ten minutes. */
function keepClean(s) {
  const run = () => clean(s).catch((error) => console.error('Cleaning failed', error.name, error.code || ''))
  const timer = setInterval(run, 600000)
  timer.unref()
  run()
  return () => clearInterval(timer)
}

module.exports = { clean, keepClean }
