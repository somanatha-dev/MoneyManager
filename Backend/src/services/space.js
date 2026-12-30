// How full the database is. When the free one is full, nobody can save anything any more.

/** Atlas counts the records as they are, not squeezed together, and every index, for all databases of the cluster. */
const most = 512 * 1024 * 1024

async function spaceOf({ db }) {
  // Only a free cluster of Atlas knows the first one. It has everything that counts.
  const { dataSize, indexSize } = await db.db
    .command({ atlasSize: 1 })
    .catch(() => db.db.command({ dbStats: 1 }))
  return { used: Math.round(dataSize + indexSize), most }
}

module.exports = { spaceOf }
