// Asks a server a few harmless questions: does it run the right version, is its database there, does the website open,
// and does it keep strangers out? It never signs in and never saves anything.
//
//   node ops/live.js                      the real server, which should run what is in main on GitHub
//   node ops/live.js <address> <commit>   another one, such as the container that GitHub tests
const { readFileSync } = require('node:fs')
const { execFileSync } = require('node:child_process')
const path = require('node:path')
const { setTimeout: sleep } = require('node:timers/promises')

const root = path.join(__dirname, '..')
/** A new version is built and started within a few minutes. A server that was asleep needs about one. */
const minutes = Number(process.env.WAIT_MINUTES || 0)

/** Phones with version 1 only know this one. It has to answer them for as long as anybody still has that version. */
const first = 'https://moneymanager-yt2i.onrender.com'
/** The phone app has the address built in, so that is the one that has to work. */
const realServer = () =>
  JSON.parse(readFileSync(path.join(root, 'Frontend-Mobile/eas.json'), 'utf8')).build.base.env
    .EXPO_PUBLIC_API_URL
const newest = () =>
  execFileSync('git', ['ls-remote', 'origin', 'refs/heads/main'], { cwd: root, encoding: 'utf8' }).split(
    '\t'
  )[0]

async function main([address = realServer(), commit = newest()]) {
  // Only the real server has to be able to send emails. The ones in tests have no key.
  const isReal = address === realServer()
  const ask = (where) => fetch(address + where, { redirect: 'manual', signal: AbortSignal.timeout(90000) })
  const questions = {
    async 'runs the right version'() {
      const { live, version } = await (await ask('/api/v1/health/live')).json()
      const same = !!version && (commit.startsWith(version) || version.startsWith(commit))
      return (
        (live === true && same) || `it is ${version || 'an older one'}, and should be ${commit.slice(0, 7)}`
      )
    },
    async 'has its database'() {
      const answer = await ask('/api/v1/health/ready')
      return (answer.status === 200 && (await answer.json()).ready === true) || 'it says ' + answer.status
    },
    async 'can send emails'() {
      const { email } = await (await ask('/api/v1/health/live')).json()
      return email === 'ok' || (!isReal && email === 'off') || `it says "${email}", and its log says why`
    },
    async 'opens the website'() {
      const page = await (await ask('/')).text()
      const [script] = /\/assets\/index-[\w-]+\.js/.exec(page) || []
      if (!script) return 'the page is not the website'
      const { status, headers } = await ask(script)
      return (status === 200 && /javascript/.test(headers.get('content-type'))) || 'its program is missing'
    },
    async 'opens the sign-in page'() {
      const { status } = await ask('/account/login')
      return status === 200 || 'it says ' + status
    },
    async 'keeps strangers out'() {
      const answers = await Promise.all(['me', 'bootstrap', 'admin/people'].map((x) => ask('/api/v1/' + x)))
      const codes = answers.map(({ status }) => status)
      return codes.every((code) => code === 401) || 'it says ' + codes.join(', ')
    },
  }
  if (isReal && address !== first)
    questions['answers old phones too, and leads old bookmarks here'] = async () => {
      const old = (where) => fetch(first + where, { redirect: 'manual', signal: AbortSignal.timeout(90000) })
      const [api, page] = await Promise.all([old('/api/v1/me'), old('/')])
      const leads = page.headers.get('location') === address + '/'
      return (
        (api.status === 401 && leads) || `it says ${api.status} to phones, and ${page.status} for the page`
      )
    }
  console.log(address)
  const end = Date.now() + minutes * 60000
  for (const [name, question] of Object.entries(questions))
    for (;;) {
      const answer = await question().catch((error) => error.cause?.code || error.name)
      if (answer === true) {
        console.log('ok   ' + name)
        break
      }
      if (Date.now() > end) {
        console.log(`FAIL ${name}: ${answer}`)
        process.exitCode = 1
        break
      }
      await sleep(5000)
    }
}
main(process.argv.slice(2))
