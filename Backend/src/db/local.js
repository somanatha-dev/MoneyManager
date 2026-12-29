// Development only. Dedicated authenticated single-node replica set, never the installed service.
const { spawn } = require('node:child_process')
const { randomBytes } = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { MongoClient } = require('mongoose').mongo
const { problem } = require('./problem')
const dir = path.join(process.env.LOCALAPPDATA || os.homedir(), 'MoneyManager', 'local-rs-v1')
const port = 27178,
  set = 'moneyLocal',
  host = '127.0.0.1:' + port
const privatePath = path.join(dir, 'credentials.json')
const wait = () => new Promise((resolve) => setTimeout(resolve, 400))
function uri(database = 'money_manager') {
  const { password } = JSON.parse(fs.readFileSync(privatePath, 'utf8'))
  return (
    'mongodb://moneyApp:' + password + '@' + host + '/' + database + '?authSource=admin&replicaSet=' + set
  )
}
async function local() {
  const net = require('node:net')
  const occupied = await new Promise((resolve) => {
    const s = net.connect(port, '127.0.0.1')
    s.once('connect', () => {
      s.destroy()
      resolve(true)
    })
    s.once('error', () => resolve(false))
  })
  const dbPath = path.join(dir, 'data'),
    key = path.join(dir, 'internal.key')
  if (!fs.existsSync(privatePath)) {
    if (occupied || fs.existsSync(dbPath)) throw problem('Local database port or directory already in use')
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
    fs.writeFileSync(
      privatePath,
      JSON.stringify({
        password: randomBytes(36).toString('hex'),
        root: randomBytes(36).toString('hex'),
      }),
      { flag: 'wx', mode: 0o600 }
    )
    fs.writeFileSync(key, randomBytes(64).toString('base64'), { mode: 0o600, flag: 'wx' })
  }
  const { password, root } = JSON.parse(fs.readFileSync(privatePath, 'utf8'))
  if (!occupied) {
    fs.mkdirSync(dbPath, { recursive: true })
    const bin =
      process.env.MONGOD_PATH ||
      (process.platform === 'win32' ? 'C:/Program Files/MongoDB/Server/8.3/bin/mongod.exe' : 'mongod')
    if (path.isAbsolute(bin) && !fs.existsSync(bin))
      throw problem('Set MONGOD_PATH to the installed mongod executable.')
    const proc = spawn(
      bin,
      [
        '--dbpath',
        dbPath,
        '--bind_ip',
        '127.0.0.1',
        '--port',
        String(port),
        '--replSet',
        set,
        '--keyFile',
        key,
        '--logpath',
        path.join(dir, 'mongo.log'),
        '--logappend',
        '--wiredTigerCacheSizeGB',
        '0.25',
      ],
      { stdio: 'ignore', windowsHide: true, detached: true }
    )
    await require('node:events').once(proc, 'spawn')
    proc.unref()
  }
  const client = new MongoClient('mongodb://' + host + '/?directConnection=true', {
    serverSelectionTimeoutMS: 15000,
  })
  try {
    const db = client.db('admin')
    let hello = await db.command({ hello: 1 })
    if (!hello.setName && !occupied) {
      try {
        await db.command({ replSetInitiate: { _id: set, members: [{ _id: 0, host }] } })
      } catch (e) {
        // A previously initialized node can still be loading its replica configuration.
        if (e.code !== 23 && e.code !== 13) throw e
      }
    }
    // Elections can also be in progress after a reboot or a rapid development restart.
    for (let i = 0; i < 60 && !hello.isWritablePrimary; i++) {
      await wait()
      hello = await db.command({ hello: 1 })
    }
    if (hello.setName !== set || !hello.isWritablePrimary) throw problem('Unexpected local database topology')
    if (!occupied) {
      try {
        await db.command({ createUser: 'moneyLocalAdmin', pwd: root, roles: ['root'] })
      } catch (e) {
        if (e.code !== 13 && e.code !== 51003) throw e
      }
    }
  } finally {
    await client.close()
  }
  const admin = new MongoClient(
    'mongodb://moneyLocalAdmin:' + root + '@' + host + '/admin?replicaSet=' + set,
    { serverSelectionTimeoutMS: 8000 }
  )
  try {
    const db = admin.db()
    // `dbAdmin` lets a new version of the server update the rules of its collections.
    const roles = ['money_manager', 'money_test'].flatMap((db) => [
      { role: 'readWrite', db },
      { role: 'dbAdmin', db },
    ])
    const [user] = (await db.command({ usersInfo: 'moneyApp' })).users
    if (!user) await db.command({ createUser: 'moneyApp', pwd: password, roles })
    else if (user.roles.length < roles.length) await db.command({ grantRolesToUser: 'moneyApp', roles })
  } finally {
    await admin.close()
  }
  console.log('MoneyManager authenticated local replica set ready on ' + host)
}
if (require.main === module)
  local().catch((e) => {
    console.error('Local database startup failed.', e.public ? e.message : e.code || e.name)
    process.exitCode = 1
  })
module.exports = { uri, dir, local }
