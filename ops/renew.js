// Makes every phone and browser read everything again after a restore.
const { Types } = require('../Backend/node_modules/mongoose')
const { contents } = require('../Backend/src/db/cleaner')

/**
 * Gives each ledger a new id. A device that saved after the backup was made knows a later version than the restored one.
 * Once as many changes were made again, it would believe that nothing is missing, and show entries that no longer exist.
 * A ledger that it does not know makes it read all of it, as after a restore in the app.
 */
async function renew(store) {
  const raw = { promoteLongs: false, promoteValues: false, promoteBuffers: false }
  const heads = await store.ledgers.collection.find({ state: 'active' }, raw).toArray()
  for (const head of heads) {
    const _id = new Types.ObjectId()
    for (const name of contents)
      await store[name].collection.updateMany({ ledger: head._id }, { $set: { ledger: _id } })
    // Only one may be active at a time, so the old one goes first.
    await store.ledgers.collection.deleteOne({ _id: head._id })
    await store.ledgers.collection.insertOne({ ...head, _id })
  }
}

module.exports = { renew }
