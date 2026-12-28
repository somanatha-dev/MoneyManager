// Home, Plan, Reports, Profile, People, backups and moving between screens.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { demo, desktop, run } from './harness.mjs'

run({
  'plan-limit': {
    hash: '#Plan',
    async run({ p, click, see, load }) {
      const budget = async () => (await load())?.plans.at(-1).budget
      const strip = p.locator('.plan-limit .strip')
      const before = demo().plans.at(-1).budget
      await strip.getByRole('button').nth(1).click()
      await click('Save', strip)
      await see('Your limit is now')
      assert.ok((await budget()) > before)
      await click('Undo')
      assert.equal(await budget(), before)
      const slider = p.getByRole('slider', { name: 'Spending limit' })
      await slider.focus()
      await slider.press('ArrowLeft')
      await click('Save', strip)
      assert.ok((await budget()) < before)
    },
  },

  'plan-salary': {
    hash: '#Plan',
    async run({ click, fill, tap, closed, see, load }) {
      await click('Salary')
      await fill('Monthly salary', '61,000.50')
      await fill('Payday', '32')
      await tap('Save')
      await see('Check the amounts and days')
      await fill('Payday', '31')
      await tap('Save')
      await closed()
      const rate = (await load()).rates.at(-1)
      assert.deepEqual([rate.since, rate.salary, rate.payday], ['2026-12', 6100050, 31])
    },
  },

  'salary-arrived': {
    hash: '#Plan',
    store: { demo: (() => ({ ...demo(), rows: demo().rows.filter((row) => row.id !== 's2') }))() },
    async run({ click, see, load }) {
      await click('It arrived')
      await see('Salary added, ₹50,000')
      const salaries = (await load()).rows.filter((row) => row.type === 'salary' && row.date > '2026-12')
      assert.equal(salaries.length, 1)
    },
  },

  reports: {
    hash: '#Reports',
    async run({ p, click, see, sheet, tap }) {
      const strip = p.locator('.report-spending .strip')
      const period = p.locator('.report-period')
      const month = await period.innerText()
      for (const name of ['Week', 'Year', 'Custom', 'Month']) await click(name, strip)
      assert.equal(await period.innerText(), month)
      await click('Earlier')
      await see('November')
      await click('Later')
      await click(/^Dining/, p.locator('.report-categories'))
      await sheet().locator('.entry').first().click()
      await sheet().getByText('Copy').waitFor()
      await tap('Back')
      await tap('Close')
      await click(/^Unnecessary/, p.locator('.report-needs'))
      await sheet().getByRole('heading', { name: 'Unnecessary' }).waitFor()
    },
  },

  'chart-by-keyboard': {
    size: desktop,
    hash: '#Reports',
    async run({ p, see }) {
      const bar = p.getByRole('button', { name: /^Saturday 26 December/ })
      await bar.focus()
      await bar.press('Enter')
      await see('Saturday 26 December')
      await see('Open this day')
    },
  },

  'home-dial': {
    async run({ p, click, sheet, tap }) {
      const dial = p.locator('.home-hero').getByRole('slider')
      await dial.focus()
      await dial.press('Home')
      await p.locator('.home-money').getByText('Open day').waitFor()
      await click('Day after')
      await click('Open day')
      await sheet().waitFor()
      await tap('Close')
      await dial.press('Escape').catch(() => {})
    },
  },

  'home-layout': {
    async run({ p, click, tap, closed, load }) {
      const top = async (name) => (await p.locator(name).boundingBox()).y
      assert.ok((await top('.home-due')) < (await top('.home-today')))
      await click('Change this page')
      await tap('Today’s entries')
      await tap('Save')
      await closed()
      assert.ok((await top('.home-today')) < (await top('.home-due')))
      assert.equal((await load('preferences')).dayFirst, true)
      await click('Change this page')
      await p.getByRole('switch', { name: 'Today’s entries' }).click()
      await tap('Save')
      await closed()
      assert.equal(await p.locator('.home-today').count(), 0)
    },
  },

  'own-ledger': {
    async run({ p, click, fill, tap, sheet, see, go, load }) {
      await click('Use my own numbers')
      await fill('Money you have now', '20000')
      await fill('Monthly salary', '50000')
      await fill('Monthly spending limit', '30000')
      await sheet().getByRole('checkbox').check()
      await tap('Start')
      await see('₹20,000')
      const personal = await load('personal')
      assert.deepEqual([personal.opening, personal.plans[0].budget], [2000000, 3000000])
      assert.equal(await load(), null)
      await p.reload()
      await see('₹20,000')
      await click('Your profile')
      await click('See demo')
      await go('Activity')
      await see('₹13,000')
      await click('Add an entry')
      await tap('Close')
      assert.deepEqual(await load('personal'), personal)
    },
  },

  people: {
    size: desktop,
    hash: '#Profile',
    async run({ p, click, tap, fill, sheet, see, load }) {
      await click('Create account')
      await fill('Name', 'Test Person')
      await fill('Email', 'nope')
      await tap('Create account')
      await sheet().getByText('Enter an email like').waitFor()
      await fill('Email', 'test@example.com')
      await tap('Create account')
      await sheet().getByText('Test’s account is ready').waitFor()
      await tap('Done')
      const people = async () => (await load('accounts')).people
      assert.equal((await people()).at(-1).email, 'test@example.com')
      const access = p.getByRole('switch', { name: 'Test Person can sign in' })
      await access.click()
      assert.equal(await access.getAttribute('aria-checked'), 'false')
      await click('Undo')
      assert.equal(await access.getAttribute('aria-checked'), 'true')
      await click(/^Test Person/)
      await tap('Admin')
      await tap('Close')
      assert.equal((await people()).at(-1).role, 'Admin')
      await see('Their entries and balances stay private to them.')
    },
  },

  profile: {
    hash: '#Profile',
    async run({ p, click, tap, fill, see, closed, load }) {
      await click('Edit')
      await fill('Name', 'Sample Name')
      await tap('Save')
      await closed()
      assert.equal((await load('accounts')).me.name, 'Sample Name')
      await click(/^Password/)
      const change = p.locator('dialog[open]').getByRole('button', { name: 'Change password' })
      assert.ok(await change.isDisabled())
      await fill('New password', 'made-up words here')
      await change.click()
      await see('No password was saved.')
      assert.doesNotMatch(await p.evaluate(() => JSON.stringify(localStorage)), /made-up/)
      await click('Sign out')
      await see('See you soon, Sample')
      await click('Sign in again')
      await see('Sample Name')
    },
  },

  categories: {
    hash: '#Profile',
    async run({ p, click, tap, fill, sheet, load }) {
      const last = async () => (await load()).cats.at(-1)
      await click(/^Categories/)
      await tap('New category')
      await fill('Name', 'Guitar')
      await tap('Use the gift icon')
      await tap('Save')
      await sheet().getByText('Guitar').waitFor()
      assert.deepEqual([(await last()).name, (await last()).icon], ['Guitar', 'gift'])
      await sheet().locator('.row', { hasText: 'Guitar' }).getByText('Archive').click()
      assert.equal((await last()).archived, true)
      await sheet().getByText('Restore').click()
      assert.equal((await last()).archived, false)
      await p.keyboard.press('Escape')
    },
  },

  backup: {
    hash: '#Profile',
    async run({ p, click, tap, sheet, closed, load, see }) {
      await click(/^Nightly review/)
      await tap('Save')
      await closed()
      const saved = await load()
      await click(/^Backup/)
      const [download] = await Promise.all([p.waitForEvent('download'), tap(/^Save a file/)])
      const path = await download.path()
      assert.deepEqual(JSON.parse(readFileSync(path, 'utf8')).ledger, saved)
      const choose = (file) => sheet().locator('input[type=file]').setInputFiles(file)
      await choose({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') })
      await sheet().getByText('not a MoneyManager backup').waitFor()
      const smaller = { ...saved, rows: saved.rows.slice(0, 5) }
      await choose({ name: 'y.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(smaller)) })
      await sheet().getByText('This file has 5 entries').waitFor()
      await tap('Replace')
      await closed()
      assert.equal((await load()).rows.length, 5)
      await see('Restored from your file.')
      await click('Undo')
      assert.equal((await load()).rows.length, saved.rows.length)
    },
  },

  reminder: {
    hash: '#Profile',
    async run({ p, click, tap, fill, sheet, load }) {
      const toggle = p.getByRole('switch', { name: 'Nightly review' })
      await toggle.click()
      const enabled = (await load()).enabled
      assert.equal(await toggle.getAttribute('aria-checked'), String(enabled))
      await click(/^Nightly review/)
      await fill('Time (IST)', '20:15')
      await tap('See how it looks')
      await sheet().getByText('Is anything missing?').waitFor()
      const { reviewed } = await load()
      await tap('That’s everything')
      await tap('Save')
      const db = await load()
      assert.deepEqual([db.reminder, db.reviewed], ['20:15', reviewed])
    },
  },

  'back-button': {
    motion: 'no-preference',
    async run({ p, click, tap, go, closed, see }) {
      await click('Add an entry')
      await tap('Bill')
      await see('Paying one of these?')
      await p.goBack()
      await see('Add a note').catch(() => {})
      assert.equal(await p.locator('dialog[open]').count(), 1)
      await p.keyboard.press('Escape')
      await closed()
      await go('Plan')
      await click(/^See all/)
      assert.match(p.url(), /#Bills$/)
      await p.reload()
      await p.locator('.bill-stack').waitFor()
      await p.goBack()
      await p.locator('.plan-limit').waitFor()
      const search = p.getByRole('button', { name: 'Search' }).filter({ visible: true })
      await search.click()
      await tap('Close')
      await closed()
      assert.ok(await search.evaluate((button) => button === document.activeElement))
    },
  },

  shortcuts: {
    size: desktop,
    async run({ p, sheet, escape, closed, theme }) {
      await p.locator('body').press('n')
      await sheet().locator('.entry-form').waitFor()
      await escape()
      await closed()
      await p.locator('body').press('/')
      await sheet().getByLabel('Search entries').waitFor()
      await escape()
      await closed()
      await p.locator('body').press('t')
      await p.locator(`html:not([data-theme=${theme}])`).waitFor()
      await p.locator('body').press('h')
      await p.locator('main[data-private=true]').waitFor()
    },
  },
})
