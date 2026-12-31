// A disposable server and a browser that reaches nothing else, for the journeys through the connected website.
import { createRequire } from 'node:module'
import { randomUUID } from 'node:crypto'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { startTest } from '../../src/db/testStore.js'
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright')

/** How long a step may take. GitHub's machines are slower than most, so they get more. */
const patience = 1000 * (process.env.MONEY_SECONDS || 12)

/** GitHub shows this next to the failed check, also to somebody who may not read the whole log. All of it is made up. */
export function report(title, text) {
  if (process.env.GITHUB_ACTIONS)
    console.log(`::error title=${title}::${text.replaceAll('%', '%25').replaceAll('\n', '%0A')}`)
}

/** With `--vite` the website comes from its source files, otherwise from the last build. */
export async function openStage(options) {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined })
  const password = randomUUID()
  const email = 'owner@example.test'
  const test = await startTest({
    ...options,
    who: { name: 'Test owner', email, password },
    chief: { password },
  })
  const { config } = test
  const vite = process.argv.includes('--vite') && (await devServer(config))
  const origin = config.origin
  const errors = []

  async function page(phone = false) {
    const context = await browser.newContext({
      viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 },
      hasTouch: phone,
      reducedMotion: 'reduce',
    })
    const p = await context.newPage()
    p.setDefaultTimeout(patience)
    await p.route('**/*', (r) =>
      r
        .request()
        .url()
        .startsWith(origin + '/') || r.request().url().startsWith('blob:')
        ? r.continue()
        : r.abort()
    )
    p.on('pageerror', (e) => {
      errors.push(e.message)
      console.error(e.message)
    })
    p.on('response', async (r) => {
      if (r.status() >= 400 && r.url().includes('/api/'))
        console.log('API', r.status(), new URL(r.url()).pathname)
    })
    return p
  }
  const stored = (tab) => tab.request.get(origin + '/api/v1/ledger/changes?since=')

  /** Shortcuts for one page. `d` is the sheet in front, and `tap` and `fill` work inside it. */
  function tools(p) {
    const d = () => p.locator('dialog[open]').last()
    const click = (name, root = p) =>
      root
        .getByRole('button', { name, exact: typeof name === 'string' })
        .filter({ visible: true })
        .first()
        .click()
    return {
      p,
      d,
      click,
      tap: (name) => click(name, d()),
      fill: (name, value) => d().getByLabel(name, { exact: true }).fill(value),
      closed: () => p.locator('dialog[open]').first().waitFor({ state: 'hidden' }),
      see: (text) => p.getByText(text, { exact: false }).filter({ visible: true }).first().waitFor(),
      /** The ledger in the database, once everything that was changed on this page has arrived. */
      async snapshot(tab = p) {
        await tab.waitForFunction(
          () => !Object.keys(sessionStorage).some((name) => name.startsWith('moneymanager:waiting'))
        )
        return (await (await stored(tab)).json()).data.ledger
      },
      async visit(name) {
        await p.goto(origin + '/?test=' + randomUUID() + '#' + name)
        await p.locator('.app[data-page="' + name.split('/')[0] + '"]').waitFor()
      },
      /** `given` is a password from the super admin. Whoever signs in with it chooses their own first. */
      async login(address, tab = p, given = '') {
        const type = (text) => tab.getByLabel('Password', { exact: true }).fill(text)
        await tab.goto(origin + '/account/login')
        await tab.getByLabel('Email').fill(address)
        await type(given || password)
        await click('Sign in', tab)
        if (given) {
          await tab.waitForURL('**/account/choose')
          await type(password)
          await click('Save and open the app', tab)
        }
        await tab.locator('.app').waitFor()
      },
    }
  }

  async function close() {
    await browser.close()
    await vite?.close?.()
    await test.close()
  }
  return { ...test, origin, email, password, errors, page, stored, tools, close }
}

async function devServer(config) {
  const root = new URL('../../../Frontend/', import.meta.url)
  const { createServer } = await import(pathToFileURL(createRequire(root).resolve('vite')))
  // Both servers use ephemeral ports and the same disposable database as the built-app checks.
  const proxy = { '/api/': config.origin, '/account/': config.origin }
  const vite = await createServer({ root: fileURLToPath(root), server: { port: 0, proxy } })
  await vite.listen()
  config.origin = 'http://127.0.0.1:' + vite.httpServer.address().port
  return vite
}
