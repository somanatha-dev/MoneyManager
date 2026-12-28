// Drives the running app in fresh browser profiles, so no saved ledger is ever touched.
// Playwright is needed only here. See "Browser checks" in the README for the settings.
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { demoBills } from '../../src/domain/bills.js'
import { sample } from '../../src/domain/model.js'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright')
export const url = process.env.MONEY_URL || 'http://127.0.0.1:5173/'
const themes = process.env.MONEY_THEME ? [process.env.MONEY_THEME] : ['light', 'dark']
// Saved ledgers depend on this name, so it is written out here instead of imported.
const prefix = 'moneymanager:salary:1:'
const shots = mkdtempSync(join(tmpdir(), 'money-checks-'))
const together = 5

export const phone = { width: 390, height: 844 }
export const desktop = { width: 1440, height: 900 }
export const demo = () => ({ ...sample(), bills: demoBills() })

function launch() {
  const executablePath = process.env.CHROME_PATH
  return chromium.launch(executablePath ? { executablePath } : { channel: 'chrome' })
}

const isLocal = (address) => address.startsWith(url) || /^(data|blob):/.test(address)

async function setup(browser, theme, { size = phone, motion = 'reduce', store = {}, prefs = {}, hash = '#Home' }) {
  const context = await browser.newContext({
    viewport: size,
    reducedMotion: motion,
    hasTouch: size.width < 700,
    acceptDownloads: true,
  })
  const saved = { ...store, preferences: { theme, ...prefs } }
  await context.addInitScript(
    ([prefix, saved]) => {
      if (sessionStorage.getItem('seeded')) return
      sessionStorage.setItem('seeded', 'yes')
      for (const [name, value] of Object.entries(saved)) localStorage.setItem(prefix + name, JSON.stringify(value))
    },
    [prefix, saved]
  )
  const p = await context.newPage()
  p.setDefaultTimeout(8000)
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
    const ours = initiator.stack?.callFrames.some((frame) => frame.url.startsWith(url))
    if (ours && !isLocal(request.url)) outside.push(request.url)
  })
  await p.route('**/*', (route) => (isLocal(route.request().url()) ? route.continue() : route.abort()))
  await p.goto(url + hash)
  await p.locator('main').waitFor()
  await p.evaluate(() => document.fonts.ready)
  return { p, context, errors, outside, theme, ...tools(p) }
}

function tools(p) {
  const sheet = () => p.locator('dialog[open]').last()
  const named = (name, root = p) =>
    root.getByRole('button', { name, exact: typeof name === 'string' }).filter({ visible: true }).first()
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
    closed: () => p.locator('dialog[open]').waitFor({ state: 'hidden' }),
    escape: () => p.keyboard.press('Escape'),
    load: (name = 'demo') => p.evaluate((key) => JSON.parse(localStorage.getItem(key)), prefix + name),
  }
}

async function attempt(browser, name, theme, options) {
  const page = await setup(browser, theme, options)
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
      Array.from({ length: together }, async () => {
        while (queue.length) if (await attempt(browser, ...queue.shift())) passed += 1
      })
    )
  } finally {
    await browser.close()
  }
  console.log(`${passed} of ${total} passed`)
  if (passed < total) process.exitCode = 1
}
