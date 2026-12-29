const mongoose = require('mongoose')
const models = require('../models')
const { isLocal } = require('./address')
const { problem } = require('./problem')

/** Opens the database and gives back every collection, ready to use. Tests pass a prefix of their own. */
async function connect(uri, { prefix = '', pool = 20 } = {}) {
  const db = await mongoose
    .createConnection(uri, {
      // Connections stay open, because opening one to a hosted database takes several round trips.
      maxPoolSize: pool,
      minPoolSize: Math.min(pool, 4),
      maxIdleTimeMS: 300000,
      serverSelectionTimeoutMS: 10000,
      // Also how long the database may be silent before it counts as gone. Otherwise everyone waits most of a minute.
      connectTimeoutMS: 10000,
      autoIndex: false,
      autoCreate: false,
      bufferCommands: false,
      writeConcern: { w: 'majority' },
    })
    .asPromise()
    .catch((error) => {
      if (error.name !== 'MongooseServerSelectionError' || !isLocal(uri)) throw error
      throw problem(
        'The database on this computer does not answer. ' +
          'Start Docker Desktop, then run "npm.cmd run db" in the Backend folder.'
      )
    })
  try {
    const { setName, msg, maxWireVersion } = await db.db.admin().command({ hello: 1 })
    if (!setName && msg !== 'isdbgrid')
      throw problem('Saving safely needs a replica set. Atlas always has one.')
    if (maxWireVersion < 25) throw problem('MongoDB 8.0 or newer is needed.')
    const store = {
      db,
      /** Everything inside happens, or none of it. It is tried again if two of them collide. */
      transaction: (work) => db.transaction(work, { writeConcern: { w: 'majority' } }),
    }
    for (const [key, model] of Object.entries(models))
      store[key] = db.model(model.name, model.schema, prefix + model.collection)
    await prepare(store)
    return store
  } catch (error) {
    await db.close()
    throw error
  }
}

/** The same checks as the schemas, kept by the database itself, whatever writes to it. */
const validatorOf = ({ schema, rules }) => ({
  $jsonSchema: schema.toJSONSchema({ useBsonType: true }),
  ...rules,
})

/** A new version can bring new rules, and not every database user may change them. Nothing was changed then. */
function explain(error) {
  if (error.code !== 13) throw error
  throw problem(
    'The database user in MONGODB_URI may not update the rules of its collections, which this version needs. ' +
      'In Atlas, open Database Access, edit that user, choose the role "Atlas admin", wait a minute and try again. ' +
      'Afterwards you can set the old role back.'
  )
}

/** Creates what is missing. Running it again changes nothing. */
async function prepare(store) {
  const found = new Map((await store.db.db.listCollections().toArray()).map((c) => [c.name, c.options]))
  await Promise.all(
    Object.entries(models).map(async ([key, model]) => {
      const { collection } = store[key]
      const validator = validatorOf(model)
      const options = found.get(collection.name)
      if (!options)
        await store.db.db.createCollection(collection.name, { validator }).catch((error) => {
          // Another server that is starting too was first.
          if (error.codeName !== 'NamespaceExists') throw error
        })
      else if (JSON.stringify(options.validator) !== JSON.stringify(validator))
        await store.db.db.command({ collMod: collection.name, validator }).catch(explain)
      // All of them in one request. Mongoose would ask for one after another.
      const indexes = model.schema.indexes().map(([fields, options]) => ({ key: fields, ...options }))
      if (indexes.length) await store.db.db.collection(collection.name).createIndexes(indexes)
    })
  )
}

module.exports = { connect }
