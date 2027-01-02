// Drives the last build of the website in fresh browsers, for someone who is signed in. The server behind it is the
// real one, with collections of its own that are thrown away at the end. No real ledger is ever touched.
// Playwright is needed only here. See "Browser checks" in the README for the settings.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtempSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { book } from '../fixtures/ledger.js'

const require = createRequire(import.meta.url)
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright')
const { startTest, createClient, join: joinApp } = require('../../../Backend/src/db/testStore.js')
const themes = process.env.MONEY_THEME ? [process.env.MONEY_THEME] : ['light', 'dark']
const prefix = 'moneymanager:salary:1:'
const shots = mkdtempSync(join(tmpdir(), 'money-checks-'))
const together = 5
/** A server takes twenty whole ledgers from one person in a quarter of an hour. After so many journeys a new one starts. */
const perServer = 18
/** How long a step may take. GitHub's machines are slower than most, so they get more. */
export const patience = 1000 * (process.env.MONEY_SECONDS || 8)

export const phone = { width: 390, height: 844 }
export const desktop = { width: 1440, height: 900 }
/** Whose money it is on every server here, and who runs it. */
export const owner = {
  name: 'Asha Rao',
  email: 'asha@example.test',
  phone: '9000000001',
  password: 'Test-' + randomUUID(),
}
export const boss = {
  name: 'Kavya Menon',
  email: 'control@example.test',
  phone: '9000000002',
  password: 'Test-' + randomUUID(),
}
export { book }

function launch() {
  const executablePath = process.env.CHROME_PATH
  return chromium.launch(executablePath ? { executablePath } : { channel: 'chrome' })
}

/** A server with these two accounts, which starts over for every journey. */
async function openServer() {
  const test = await startTest({ who: owner, chief: boss, codesPerAddress: 1000 })
  const { store, config } = test
  const users = await store.users.collection.find({}).toArray()
  const person = users.find(({ email }) => email === owner.email)
  // Whether their use may be counted was asked already. One journey in controls.mjs is about that.
  person.prefs = { counted: false }
  return {
    ...test,
    origin: config.origin,
    person: String(person._id),
    /**
     * Leaves only the two accounts, more `people` and this ledger. Without a ledger the owner is new. With `both` there is
     * one account for both, as before version 3.
     */
    async startOver(ledger, people, both) {
      await Promise.all(Object.values(store.db.models).map((model) => model.deleteMany({})))
      await store.users.collection.insertMany(users.map((user) => ({ ...user })))
      const client = async ({ email, password }) => {
        const call = createClient(config)
        await call('auth/sessions', { email, password }, { status: 201 })
        return call
      }
      if (people.length) {
        const control = await client(boss)
        for (const guest of people) await control('admin/people', guest, { status: 201 })
      }
      if (ledger) {
        const theirs = await client(owner)
        const { data } = await theirs('imports/validate', { ledger })
        await theirs('imports/' + data.importId + '/commit', { confirmed: true }, { status: 201 })
      }
      if (!both) return
      await store.users.deleteOne({ email: boss.email })
      await store.users.updateOne({ email: owner.email }, { $set: { role: 'Super admin' } })
    },
  }
}

async function signIn(context, origin, { email, password }) {
  const { data } = await (await context.request.get(origin + '/api/v1/auth/csrf')).json()
  const answer = await context.request.post(origin + '/api/v1/auth/sessions', {
    data: { email, password },
    headers: { Origin: origin, 'X-CSRF-Token': data.csrf },
  })
  assert.equal(answer.status(), 201, await answer.text())
}

async function setup(browser, server, theme, options) {
  const { size = phone, motion = 'reduce', ledger = book(), people = [], prefs = {}, hash = '#Home' } = options
  // `as` is who is signed in: the owner, the super admin, one of `people` who then has a password already, or nobody.
  const { as = owner, both = false, start = '/' + hash } = options
  const { origin } = server
  const isLocal = (address) => address.startsWith(origin + '/') || /^(data|blob):/.test(address)
  await server.startOver(ledger, people, both)
  const context = await browser.newContext({
    viewport: size,
    reducedMotion: motion,
    hasTouch: size.width < 700,
    acceptDownloads: true,
  })
  if (as && ![owner, boss].includes(as)) {
    const control = createClient(server.config)
    await control('auth/sessions', { email: boss.email, password: boss.password }, { status: 201 })
    await joinApp(control, createClient(server.config), as)
  }
  if (as) await signIn(context, origin, as)
  await context.addInitScript(
    ([prefix, saved]) => {
      if (sessionStorage.getItem('seeded')) return
      sessionStorage.setItem('seeded', 'yes')
      for (const [name, value] of Object.entries(saved)) localStorage.setItem(prefix + name, JSON.stringify(value))
    },
    // Yesterday was asked about already, so the nightly review does not open in the middle of a journey.
    [prefix, { preferences: { theme, ...prefs }, ['reminders.' + server.person]: { sent: ['2026-12-26'] } }]
  )
  const p = await context.newPage()
  p.setDefaultTimeout(patience)
  const errors = []
  p.on('pageerror', (error) => errors.push(error.message))
  p.on('console', (message) => {
    const text = message.text()
    if (message.type() === 'error' && !text.startsWith('Failed to load resource')) errors.push(text)
  })
  // Nothing may leave the app. Antivirus software and extensions add scripts of their own to the
  // page: those are blocked too, but only requests started by the app count against it.
  const outside = []
  const network = await context.newCDPSession(p)
  await network.send('Network.enable')
  network.on('Network.requestWillBeSent', ({ request, initiator }) => {
    const ours = initiator.stack?.callFrames.some((frame) => frame.url.startsWith(origin))
    if (ours && !isLocal(request.url)) outside.push(request.url)
  })
  await p.route('**/*', (route) => (isLocal(route.request().url()) ? route.continue() : route.abort()))
  await p.goto(origin + start)
  await p.locator('main').waitFor()
  await p.evaluate(() => document.fonts.ready)
  const signedInLongAgo = () =>
    server.store.sessions.collection.updateMany({}, { $set: { created: new Date(Date.now() - 3600000) } })
  /** Somebody else signs in, in the same browser. */
  async function become(person) {
    await context.clearCookies()
    await p.evaluate(() => {
      sessionStorage.removeItem('moneymanager:open')
      localStorage.removeItem('moneymanager:accounts')
    })
    await signIn(context, origin, person)
    await p.goto(origin + '/')
    await p.reload()
    await p.locator('.app').waitFor()
  }
  return { p, context, errors, outside, theme, server, origin, signedInLongAgo, become, ...tools(p, origin) }
}

function tools(p, origin) {
  /** As the account that is open in this tab. */
  const ask = async (path) => {
    const who = await p.evaluate(() => sessionStorage.getItem('moneymanager:open'))
    const headers = who ? { 'X-Account': who } : {}
    return (await (await p.request.get(origin + '/api/v1' + path, { headers })).json()).data
  }
  /** Every change has reached the server. */
  const sent = () =>
    p.waitForFunction(() => !Object.keys(sessionStorage).some((name) => name.startsWith('moneymanager:waiting')))
  const sheet = () => p.locator('dialog[open]').last()
  const named = (name, root = p) =>
    root
      .getByRole('button', { name, exact: typeof name === 'string' })
      .filter({ visible: true })
      .first()
  const click = (name, root) => named(name, root).click()
  return {
    sheet,
    named,
    click,
    // Clicks and fields inside the sheet in front.
    tap: (name) => click(name, sheet()),
    fill: (name, value) => sheet().getByLabel(name, { exact: true }).fill(value),
    go: (name) => click(name, p.locator('nav:visible').first()),
    see: (text, root = p.locator('body')) =>
      root.getByText(text, { exact: false }).filter({ visible: true }).first().waitFor(),
    gone: (text) => p.getByText(text, { exact: false }).filter({ visible: true }).first().waitFor({ state: 'hidden' }),
    /** Every sheet, also when one was opened from another. */
    closed: () => p.waitForFunction(() => !document.querySelector('dialog[open]')),
    escape: () => p.keyboard.press('Escape'),
    /** The ledger as it is in the database, or null when there is none. */
    async load() {
      await sent()
      return (await ask('/ledger/changes?since='))?.ledger ?? null
    },
    /** What the server answers to any other question. */
    ask,
    /** What this browser remembers by itself. */
    local: (name) => p.evaluate((key) => JSON.parse(localStorage.getItem(key)), prefix + name),
  }
}

async function attempt(browser, server, name, theme, options) {
  const page = await setup(browser, server, theme, options)
  try {
    await options.run(page)
    assert.deepEqual(page.errors, [], 'page errors')
    assert.deepEqual(page.outside, [], 'requests that left the app')
    console.log('ok  ', theme.padEnd(5), name)
    return true
  } catch (error) {
    const file = join(shots, `${name}-${theme}.png`)
    await page.p.screenshot({ path: file }).catch(() => {})
    console.log('FAIL', theme.padEnd(5), name, '\n    ', error.message.split('\n').slice(0, 9).join('\n     '))
    console.log('     ', [...page.errors].join(' | ').slice(0, 300), file)
    // GitHub shows this next to the failed check, also to somebody who may not read the whole log.
    const words = error.message.slice(0, 700).replaceAll('%', '%25').replaceAll('\n', '%0A')
    if (process.env.GITHUB_ACTIONS) console.log(`::error title=${name}, ${theme}::${words}`)
    return false
  } finally {
    await page.context.close()
  }
}

// Runs every journey in both themes, a few at a time. Words after the file name pick journeys.
export async function run(journeys) {
  const wanted = process.argv.slice(2)
  const queue = Object.entries(journeys)
    .filter(([name]) => !wanted.length || wanted.some((word) => name.includes(word)))
    .flatMap(([name, options]) => themes.map((theme) => [name, theme, options]))
  const total = queue.length
  const browser = await launch()
  let passed = 0
  try {
    await Promise.all(
      Array.from({ length: Math.min(together, total) }, async () => {
        while (queue.length) {
          const server = await openServer()
          try {
            for (let i = 0; i < perServer && queue.length; i++)
              if (await attempt(browser, server, ...queue.shift())) passed += 1
          } finally {
            await server.close()
          }
        }
      })
    )
  } finally {
    await browser.close()
  }
  console.log(`${passed} of ${total} passed`)
  if (passed < total) process.exitCode = 1
}
