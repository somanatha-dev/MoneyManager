// The questions for a server have to notice when something is wrong with it.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { createServer } = require('node:http')
const { once } = require('node:events')
const path = require('node:path')
const { promisify } = require('node:util')
const execFile = promisify(require('node:child_process').execFile)

const commit = '56972795e6ca1956db3e0b3680d34833e8472415'
const good = {
  '/api/v1/health/live': [200, { live: true, version: commit, email: 'off' }],
  '/api/v1/health/ready': [200, { ready: true }],
  '/': [200, '<script src="/assets/index-Ab_1-2.js"></script>'],
  '/assets/index-Ab_1-2.js': [200, 'start()', 'text/javascript'],
  '/account/login': [200, 'Sign in'],
  '/api/v1/me': [401, {}],
  '/api/v1/bootstrap': [401, {}],
  '/api/v1/admin/people': [401, {}],
}
/** What it says about a server that gives these answers. */
async function ask(answers) {
  const server = createServer(({ url }, res) => {
    const [status, body, type = 'text/html'] = { ...good, ...answers }[url] || [404, '']
    res
      .writeHead(status, { 'Content-Type': type })
      .end(typeof body === 'string' ? body : JSON.stringify(body))
  }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = 'http://127.0.0.1:' + server.address().port
  const env = { ...process.env, WAIT_MINUTES: '' }
  const run = [path.join(__dirname, 'live.js'), address, commit]
  const said = await execFile(process.execPath, run, { env }).catch((error) => error)
  await new Promise((resolve) => server.close(resolve))
  return { code: said.code || 0, failed: said.stdout.match(/^FAIL .*/gm) || [] }
}

test('a healthy server passes, also when it only gives the short name of its version', async () => {
  assert.deepEqual(await ask({}), { code: 0, failed: [] })
  assert.equal(
    (await ask({ '/api/v1/health/live': [200, { live: true, version: '5697279', email: 'ok' }] })).code,
    0
  )
})

test('whatever is wrong is noticed', async () => {
  const cases = [
    [
      { '/api/v1/health/live': [200, { live: true, version: 'c5d5e8f', email: 'ok' }] },
      /it is c5d5e8f, and should be 5697279/,
    ],
    [{ '/api/v1/health/live': [200, { live: true, email: 'ok' }] }, /an older one/],
    [
      { '/api/v1/health/live': [200, { live: true, version: commit, email: 'failing' }] },
      /emails: it says "failing"/,
    ],
    [{ '/api/v1/health/ready': [503, { ready: false }] }, /database: it says 503/],
    [{ '/': [200, 'Something else'] }, /not the website/],
    [{ '/assets/index-Ab_1-2.js': [200, 'Something else', 'text/html'] }, /program is missing/],
    [{ '/api/v1/bootstrap': [200, { data: {} }] }, /strangers out: it says 401, 200, 401/],
  ]
  await Promise.all(
    cases.map(async ([answers, expected]) => {
      const { code, failed } = await ask(answers)
      assert.equal(code, 1)
      assert.equal(failed.length, 1)
      assert.match(failed[0], expected)
    })
  )
})
