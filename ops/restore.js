// Puts one backup into an empty database, inside the container. Restore.ps1 starts it and passes the private key in.
const { writeFile } = require('node:fs/promises')
const { text } = require('node:stream/consumers')
const { connect } = require('../Backend/src/db')
const { problem } = require('../Backend/src/db/problem')
const { MongoClient } = require('../Backend/node_modules/mongoose').mongo
const { checkBackup } = require('./check')
const { renew } = require('./renew')
const { databaseOf, memory, reason, unpack } = require('./tools')

/** The database of the project in Docker, for practising. It is the only one that is ever emptied first. */
const practice = 'mongodb://host.docker.internal:27180/money_restored?directConnection=true'

async function main() {
  const uri = process.env.DATABASE_URI || practice
  const name = databaseOf(uri)
  const [key] = /AGE-SECRET-KEY-1[0-9A-Z]{58}/.exec((await text(process.stdin)).toUpperCase()) || []
  if (!key) throw problem('This is not a private key. It begins with AGE-SECRET-KEY-1.')
  await writeFile(memory + 'owner.key', key + '\n', { mode: 0o600 })

  const client = await new MongoClient(uri, { serverSelectionTimeoutMS: 15000 }).connect()
  const target = client.db(name)
  if (uri === practice) await target.dropDatabase()
  // Nothing is ever written over records that exist. A new name at the end of the address makes a new database.
  else if ((await target.listCollections().toArray()).length)
    throw problem(`The database "${name}" is not empty. Choose a new name at the end of the address.`)
  await client.close()

  const began = Date.now()
  await unpack({ file: '/backups/' + process.env.BACKUP_NAME, key: memory + 'owner.key', uri })
  const store = await connect(uri, { pool: 5 })
  await renew(store)
  const { people, ledgers, entries, problems } = await checkBackup(store)
  await store.db.close()
  if (!people) throw problem('Nothing was restored: there is nobody in this backup.')
  for (const text of problems.slice(0, 20)) console.log('LOOK AT THIS: ' + text)
  const seconds = Math.ceil((Date.now() - began) / 1000)
  console.log(
    `Restored into "${name}" in ${seconds} seconds: ${people} people, ${ledgers} ledgers, ${entries} entries.`
  )
  return problems.length ? 2 : 0
}

main()
  .catch((error) => {
    console.log(reason(error))
    return 1
  })
  .then((code) => process.exit(code))
