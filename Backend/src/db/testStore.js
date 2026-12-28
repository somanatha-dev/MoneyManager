const { connect } = require('./index')
const { uri } = require('./local')
const { randomUUID } = require('node:crypto')
const { createApp } = require('../app')
const { bootstrap } = require('../services/identity')
async function startTest() {
  const prefix = 'test_' + randomUUID().replaceAll('-', '') + '_'
  const store = await connect(uri('money_test'), { prefix })
  const messages = []
  const config = {
    origin: 'http://127.0.0.1',
    now: () => Date.parse('2026-12-27T16:00:00Z'),
    deliver: async (to, purpose, link) => messages.push({ to, purpose, link }),
  }
  const server = createApp(store, config).listen(0, '127.0.0.1')
  await require('node:events').once(server, 'listening')
  config.origin += ':' + server.address().port
  const secret = await bootstrap(store).catch(async (error) => {
    await close()
    throw error
  })
  async function close() {
    await new Promise((resolve) => server.close(resolve))
    if (store.db.name !== 'money_test' || !/^test_[0-9a-f]{32}_$/.test(prefix))
      throw Error('Unexpected database')
    for (const m of Object.values(store.db.models)) {
      if (!m.collection.name.startsWith(prefix)) throw Error('Wrong collection')
      await m.collection.drop()
    }
    await store.db.close()
  }
  return { store, secret, config, messages, close }
}
module.exports = { startTest }
