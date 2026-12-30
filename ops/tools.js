// Runs the tools of MongoDB and age inside the container, and says in plain words what went wrong.
const { spawn } = require('node:child_process')
const { mkdir, writeFile } = require('node:fs/promises')
const { setTimeout: sleep } = require('node:timers/promises')
const { MongoClient } = require('../Backend/node_modules/mongoose').mongo
const { problem } = require('../Backend/src/db/problem')

/** Lives in memory only. See docker-compose.backup.yml. */
const memory = '/memory/'

/** What a failed tool said, for someone who has to do something about it. An address holds a password, so none stays. */
function explain(text) {
  if (/bad auth|auth error|authentication ?failed/i.test(text))
    return 'The database refuses the user name or the password in its address.'
  if (/not authorized|not allowed to do action/i.test(text))
    return 'The database user in this address does not have the rights for this. See ops/README.md, Setting it up.'
  if (/no such host|server misbehaving|ENOTFOUND|ESERVFAIL|EAI_AGAIN|ETIMEOUT/i.test(text))
    return 'The address of the database was not found. Is this computer online, and is the address right?'
  if (/tls: internal error|alert internal error|server selection|ServerSelection|ECONNREFUSED/i.test(text))
    return (
      'The database does not answer. For Atlas this mostly means that the internet address of this computer has ' +
      'changed: in Atlas, open Network Access, choose Add IP Address and then Add Current IP Address.'
    )
  if (/no identity matched/i.test(text)) return 'This key does not open this backup.'
  if (/corruption found|unexpected EOF|failed to decrypt/i.test(text))
    return 'The file is damaged or not complete.'
  if (/no space left/i.test(text)) return 'There is not enough space.'
  const lines = text
    .replace(/mongodb(\+srv)?:\/\/\S+/g, '(address)')
    .trim()
    .split('\n')
  return lines.slice(-3).join('\n') || 'It failed without a reason.'
}

/** Why something stopped. Our own sentences stay as they are. */
const reason = (error) => (error.public ? error.message : explain(String(error)))

/** Runs one line of shell. What it needs goes in as variables, so that nothing in a setting can be run by mistake. */
async function shell(line, variables = {}) {
  const tool = spawn('bash', ['-o', 'pipefail', '-c', line], {
    env: { ...process.env, ...variables },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let [said, complained] = ['', '']
  tool.stdout.on('data', (text) => (said += text))
  tool.stderr.on('data', (text) => (complained = (complained + text).slice(-20000)))
  const code = await new Promise((resolve, reject) => tool.once('error', reject).once('close', resolve))
  if (code) throw problem(explain(complained))
  return said.trim()
}

/** The name of the database at the end of an address. Without one, the tools would take every database there is. */
function databaseOf(uri = '') {
  const [, name] = /^mongodb(?:\+srv)?:\/\/[^/]+\/([^/?]+)(?:\?|$)/.exec(uri) || []
  if (!name || ['admin', 'local', 'config'].includes(name))
    throw problem('The address needs the name of the database, between the last / and the ?.')
  return name
}
/**
 * The same address without that name, for putting things in. There, a name means "only what came from a database called
 * this", and mongorestore says nothing when that is nothing. Without a name, the user still has to be looked up in it.
 */
function withoutDatabase(uri) {
  const name = databaseOf(uri)
  const lookup = !uri.startsWith('mongodb+srv:') && uri.includes('@') && !/[?&]authSource=/i.test(uri)
  const bare = uri.replace(/^([^/]+\/\/[^/]+\/)[^/?]+/, '$1')
  return lookup ? bare + (bare.includes('?') ? '&' : '?') + 'authSource=' + name : bare
}
/** The tools read an address from a file, because every program can see what another one was started with. */
async function addressFile(name, uri) {
  await writeFile(memory + name, 'uri: ' + JSON.stringify(uri), { mode: 0o600 })
  return memory + name
}

/** Whether this user could also change records. A backup never needs that, and its address is stored on a computer. */
async function mayWrite(uri) {
  const client = await new MongoClient(uri, { serverSelectionTimeoutMS: 15000 }).connect()
  try {
    const status = client.db().command({ connectionStatus: 1, showPrivileges: true })
    // Not being told is no reason to have no backup.
    const { authInfo } = await status.catch(() => ({}))
    return !!authInfo?.authenticatedUserPrivileges?.some(({ actions }) => actions.includes('remove'))
  } finally {
    await client.close()
  }
}

/**
 * Opens a backup and puts everything in it into the database of an address, whatever its database was called before.
 * An old record can break a rule that came later. It is put in all the same, because on a bad day everything counts.
 */
async function unpack({ file, key, uri }) {
  const config = await addressFile('target.yml', withoutDatabase(uri))
  await shell(
    'age --decrypt --identity "$KEY" "$FILE" | mongorestore --config="$CONFIG" --archive --gzip --stopOnError ' +
      `--bypassDocumentValidation --nsFrom='$db$.$collection$' --nsTo="$DATABASE"'.$collection$'`,
    { KEY: key, FILE: file, CONFIG: config, DATABASE: databaseOf(uri) }
  )
}

/** An empty database that only this container can reach, and that is gone afterwards. */
async function startDatabase() {
  await mkdir(memory + 'db')
  const options = '--replSet check --bind_ip 127.0.0.1 --nounixsocket --wiredTigerCacheSizeGB 0.5 --quiet'
  const server = spawn(
    'mongod',
    [...options.split(' '), '--dbpath', memory + 'db', '--logpath', memory + 'log'],
    { stdio: 'ignore' }
  )
  const address = (name) => `mongodb://127.0.0.1:27017/${name}?directConnection=true`
  const client = await new MongoClient(address('admin')).connect()
  const admin = client.db()
  await admin.command({ replSetInitiate: { _id: 'check', members: [{ _id: 0, host: '127.0.0.1:27017' }] } })
  while (!(await admin.command({ hello: 1 })).isWritablePrimary) await sleep(100)
  return {
    address,
    async stop() {
      await client.close()
      server.kill()
    },
  }
}

module.exports = {
  addressFile,
  databaseOf,
  explain,
  mayWrite,
  memory,
  reason,
  shell,
  sleep,
  startDatabase,
  unpack,
  withoutDatabase,
}
