// Makes one backup, inside the container: copy, encrypt, open again, check, keep. Run-Backup.ps1 starts it.
// It ends with 0 if all is well, with 2 if there is a backup that somebody should look at, and with 1 if there is none.
const { readFile, readdir, rename, rm, stat, writeFile } = require('node:fs/promises')
const { connect } = require('../Backend/src/db')
const { problem } = require('../Backend/src/db/problem')
const { checkBackup, fewer } = require('./check')
const { tooOld } = require('./files')
const {
  addressFile,
  databaseOf,
  mayWrite,
  memory,
  reason,
  shell,
  sleep,
  startDatabase,
  unpack,
} = require('./tools')

const folder = '/backups/'
const attempts = 3
/** Deletes files that were never finished. */
async function removeParts() {
  for (const name of await readdir(folder)) if (name.endsWith('.part')) await rm(folder + name)
}

/** What the last good backup had in it, and which files are gone since. Run-Backup.ps1 reads it too. */
const summary = folder + 'last.json'
const lastTime = () =>
  readFile(summary, 'utf8')
    .then(JSON.parse)
    .catch(() => null)

/** Copies the database into a file that is encrypted before a single byte of it is written. */
async function copy(uri, file, keys) {
  const config = await addressFile('source.yml', uri)
  await shell(
    'mongodump --config="$CONFIG" --archive --gzip | age --recipient "$OWNER" --recipient "$ONCE" --output "$FILE"',
    { CONFIG: config, FILE: file, OWNER: keys.owner, ONCE: keys.once }
  )
}
/** Opens that file again, exactly as it is on the disk, and checks what is in it. */
async function open(database, file, name) {
  const uri = database.address(name)
  await unpack({ file, key: memory + 'once.key', uri })
  const store = await connect(uri, { pool: 5 })
  try {
    return await checkBackup(store)
  } finally {
    await store.db.dropDatabase()
    await store.db.close()
  }
}

async function main() {
  const { DATABASE_URI: uri, AGE_PUBLIC_KEY: owner, BACKUP_NAME: name } = process.env
  const source = databaseOf(uri)
  if (!/^age1[0-9a-z]{58}$/.test(owner))
    throw problem('The public key is missing. Run Install-Backup.ps1 again.')
  if (await mayWrite(uri))
    console.log(
      'Note: this database user may also change records. One that can only read is safer. See ops/README.md.'
    )
  const part = folder + name + '.part'

  // The owner's private key is not on this computer. A second key opens the file too, so that it can be checked. It is
  // made for this one backup, only ever exists in memory, and is lost when the container ends.
  await shell('age-keygen --output "$KEY"', { KEY: memory + 'once.key' })
  const once = await shell('age-keygen -y "$KEY"', { KEY: memory + 'once.key' })

  const database = await startDatabase()
  let found
  for (let attempt = 1; ; attempt++) {
    await copy(uri, part, { owner, once })
    // From here on there is a backup. If the check itself breaks down, that is a problem, but no reason to have none.
    found = await open(database, part, 'copy' + attempt).catch((error) => ({
      problems: ['It could not be checked. ' + reason(error)],
    }))
    if (found.people === 0)
      throw problem(`There is nobody in the database "${source}". Is this the right name in the address?`)
    if (!found.problems.length || attempt === attempts) break
    // Somebody may have saved in the middle of it, because Atlas cannot freeze a free database for a moment.
    console.log(`Something does not fit together, so it is copied again. ${found.problems[0]}`)
    await sleep(10000)
  }
  await database.stop()

  const { problems, ...numbers } = found
  // One with a problem is kept as well. It is far better than none, and can hold everything that matters.
  const file = name + (problems.length ? '-problem' : '') + '.archive.gz.age'
  await rename(part, folder + file)
  const { size } = await stat(folder + file)
  const { people, ledgers, entries } = numbers
  const counted = found.people ? `${people} people, ${ledgers} ledgers, ${entries} entries, ` : ''
  console.log(`${file}: ${counted}${Math.ceil(size / 1024)} KB.`)

  const last = await lastTime()
  const warnings = [...problems, ...fewer(last, numbers)]
  for (const warning of warnings.slice(0, 20)) console.log('LOOK AT THIS: ' + warning)
  // While something is wrong, nothing old is deleted. It may be needed.
  const gone = warnings.length ? [] : tooOld(await readdir(folder))
  for (const old of gone) await rm(folder + old)
  if (gone.length) console.log(`Deleted because of their age: ${gone.join(', ')}`)
  if (!problems.length) await writeFile(summary, JSON.stringify({ file, ...numbers, gone }, null, 2) + '\n')
  if (!warnings.length) console.log('It was opened again, and everything in it is right.')
  return warnings.length ? 2 : 0
}

// What is not finished is removed afterwards, and before, in case the computer was switched off in the middle of it.
removeParts()
  .then(main)
  .catch(async (error) => {
    console.log(reason(error))
    await removeParts()
    return 1
  })
  .then((code) => process.exit(code))
