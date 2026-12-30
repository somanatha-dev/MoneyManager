// Questions in the window of a command. What is secret is typed here, so that it is never part of a command, a file or a log.
const readline = require('node:readline')
const { Writable } = require('node:stream')
const { problem } = require('./problem')

/** Questions, one after another. What is typed for a hidden one does not show. */
function asking() {
  let hidden = false
  const output = new Writable({
    write(chunk, encoding, done) {
      if (!hidden) process.stdout.write(chunk)
      done()
    },
  })
  const lines = readline.createInterface({ input: process.stdin, output, terminal: !!process.stdin.isTTY })
  lines.on('SIGINT', () => lines.close())
  const typed = lines[Symbol.asyncIterator]()
  async function ask(question, secret = false) {
    lines.setPrompt(question)
    lines.prompt()
    hidden = secret
    const { value, done } = await typed.next()
    if (hidden || !process.stdin.isTTY) process.stdout.write('\n')
    hidden = false
    if (done) throw problem('Nothing was changed.')
    return value
  }
  return { ask, close: () => lines.close() }
}
module.exports = { asking }
