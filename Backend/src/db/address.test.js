// Nothing on this computer may reach the real records, not even with their address in .env.
require('../ai/guard')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { promisify } = require('node:util')
const execFile = promisify(require('node:child_process').execFile)
const { address, isLocal, testAddress } = require('./address')

// Made up, and put together here so that nothing that searches the code for secrets takes it for a real one.
const someone = 'someone:hidden-word@'
const atlas = 'mongodb+srv://' + someone + 'nobody.invalid.mongodb.net/money_manager'
const elsewhere = [
  atlas,
  'mongodb://' + someone + 'nobody-shard-00-00.invalid.mongodb.net:27017/money_test?tls=true',
  // One place on this computer does not make the others harmless.
  'mongodb://127.0.0.1:27180,nobody.invalid.mongodb.net:27017/money_test',
  'mongodb://127.0.0.1.nobody.invalid/money_test',
  'mongodb://localhost@nobody.invalid/money_test',
  'mongodb://192.168.1.20:27017/money_test',
  'not an address',
]

test('a server that is not on a host only uses a database on this computer', () => {
  assert.match(address({}), /^mongodb:\/\/127\.0\.0\.1:27180\/money_dev\?/)
  assert.equal(address({ MONGODB_URI: '' }), address({}))
  for (const uri of ['mongodb://localhost:27017/mine', 'mongodb://[::1]:27017/mine'])
    assert.equal(address({ MONGODB_URI: uri }), uri)
  for (const uri of elsewhere)
    for (const NODE_ENV of [undefined, '', 'development', 'test', 'Production']) {
      assert.equal(isLocal(uri), false, uri)
      assert.throws(
        () => address({ MONGODB_URI: uri, NODE_ENV }),
        (error) => error.public && !error.message.includes('hidden-word')
      )
    }
})

test('a server on a host uses the address it was given, and never one of its own', () => {
  assert.equal(address({ MONGODB_URI: atlas, NODE_ENV: 'production' }), atlas)
  assert.throws(() => address({ NODE_ENV: 'production' }), /Set MONGODB_URI/)
})

test('tests only accept the database that is made for them', () => {
  assert.match(testAddress({}), /^mongodb:\/\/127\.0\.0\.1:27180\/money_test\?/)
  const own = 'mongodb://127.0.0.1:27017/money_test?replicaSet=rs0'
  assert.equal(testAddress({ TEST_MONGODB_URI: own }), own)
  // Also the one for trying things out, because somebody may keep something there.
  const others = ['mongodb://127.0.0.1:27180/money_dev', 'mongodb://127.0.0.1:27180', '']
  for (const uri of [...elsewhere, ...others])
    assert.throws(() => testAddress({ TEST_MONGODB_URI: uri }), /money_test/, uri)
})

/** What a program says before it ends, and how it ends. */
const run = (command, settings) =>
  execFile(process.execPath, command, {
    cwd: path.join(__dirname, '../..'),
    env: { ...process.env, ...settings },
    timeout: 60000,
  }).catch((error) => error)

test('the server and its commands stop before they connect', async () => {
  const commands = [
    ['server.js'],
    ['src/ai/cli.js', 'status'],
    ['src/db/superadmin.js', 'someone@example.test', '9000000001', 'Someone'],
  ]
  await Promise.all(
    commands.map(async (command) => {
      const { code, stdout, stderr } = await run(command, { NODE_ENV: '', MONGODB_URI: atlas })
      assert.equal(code, 1, command[0])
      assert.match(stderr, /MONGODB_URI is not a database on this computer/, command[0])
      assert.ok(!(stdout + stderr).includes('hidden-word'), command[0])
    })
  )
})

test('the commands for the real server need nothing but the two settings in DEPLOY.md', async () => {
  // Nothing answers there, so they get as far as connecting and no further.
  const settings = { NODE_ENV: 'production', MONGODB_URI: 'mongodb://127.0.0.1:9/nothing', PUBLIC_APP_URL: '' }
  const commands = [
    ['src/ai/cli.js', 'status'],
    ['src/db/superadmin.js', 'someone@example.test', '9000000001', 'Someone'],
  ]
  const ends = await Promise.all(commands.map((command) => run(command, settings)))
  for (const { code, stderr } of ends) {
    assert.equal(code, 1)
    assert.match(stderr, /The database on this computer does not answer/)
  }
})
