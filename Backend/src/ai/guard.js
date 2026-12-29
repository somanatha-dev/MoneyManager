// Loaded by every test. No test may leave this computer, whatever is in .env, so a connection to anywhere else
// fails at once and is remembered.
const net = require('node:net')

const blocked = []
const here = new Set(['127.0.0.1', '::1', 'localhost', undefined, ''])
const { connect } = net.Socket.prototype
if (!connect.guarded) {
  net.Socket.prototype.connect = function (...args) {
    const [first] = Array.isArray(args[0]) ? args[0] : args
    const host = typeof first === 'object' ? first.host : typeof args[1] === 'string' ? args[1] : undefined
    if (here.has(host)) return connect.apply(this, args)
    blocked.push(host)
    throw Error('A test tried to reach ' + host)
  }
  net.Socket.prototype.connect.guarded = true
}
module.exports = { blocked }
