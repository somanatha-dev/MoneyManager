// Which database is used. Only a server on a host may use a hosted one. Everywhere else it is the one in Docker on this
// computer, so nothing that is tried out or tested here can ever touch real records.
const { MongoClient } = require('mongoose').mongo
const { problem } = require('./problem')

const here = new Set(['127.0.0.1', '::1', 'localhost'])
// The replica set in Docker calls itself by another port than the one it has out here, so nobody may ask it for one.
const docker = (database) => 'mongodb://127.0.0.1:27180/' + database + '?directConnection=true'

/** The parts of an address, or nothing if it is not one. This does not connect. */
function read(uri) {
  try {
    return new MongoClient(uri).options
  } catch {
    return null
  }
}
/** Whether an address leads to this computer and nowhere else. */
function isLocal(uri) {
  const parts = read(uri)
  return !!parts && !parts.srvHost && parts.hosts.every(({ host }) => here.has(host))
}

/** The database of the server and of its commands. */
function address({ MONGODB_URI: uri, NODE_ENV } = process.env) {
  if (NODE_ENV === 'production') {
    if (!uri) throw problem('Set MONGODB_URI for production.')
    return uri
  }
  if (!uri) return docker('money_dev')
  if (!isLocal(uri))
    throw problem(
      'MONGODB_URI is not a database on this computer, and only a server on a host may use another one. ' +
        'Leave it empty in Backend/.env to use the database in Docker. See Backend/README.md, The database.'
    )
  return uri
}
/** The database of the tests. They write and delete, so no other one is ever accepted. */
function testAddress({ TEST_MONGODB_URI: uri = docker('money_test') } = process.env) {
  if (!isLocal(uri) || read(uri).dbName !== 'money_test')
    throw problem('TEST_MONGODB_URI has to be the database money_test on this computer.')
  return uri
}
module.exports = { address, isLocal, testAddress }
