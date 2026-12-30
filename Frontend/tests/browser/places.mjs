// Home, Plan, Reports, Profile, People, backups and moving between screens.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { book, desktop, owner, run } from './harness.mjs'

run({
  'plan-limit': {
    hash: '#Plan',
    async run({ p, click, see, load }) {
      const budget = async () => (await load()).plans.at(-1).budget
      const strip = p.locator('.plan-limit .strip')
      const before = book().plans.at(-1).budget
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
    ledger: { ...book(), rows: book().rows.filter((row) => row.id !== 's2') },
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
    async run({ p, click, tap, closed, ask }) {
      const top = async (name) => (await p.locator(name).boundingBox()).y
      assert.ok((await top('.home-due')) < (await top('.home-today')))
      await click('Change this page')
      await tap('Today’s entries')
      await tap('Save')
      await closed()
      assert.ok((await top('.home-today')) < (await top('.home-due')))
      await p.waitForResponse((answer) => answer.url().endsWith('/me/preferences')).catch(() => {})
      assert.equal((await ask('/me/preferences')).dayFirst, true)
      await click('Change this page')
      await p.getByRole('switch', { name: 'Today’s entries' }).click()
      await tap('Save')
      await closed()
      assert.equal(await p.locator('.home-today').count(), 0)
    },
  },

  // Someone new finds nothing but their own numbers.
  'new-account': {
    ledger: null,
    async run({ p, fill, tap, sheet, see, go, closed, load }) {
      await sheet().getByText('Start with your numbers').waitFor()
      assert.equal(await load(), null)
      await fill('Money you have now', '20000')
      await fill('Monthly salary', '50000')
      await fill('Monthly spending limit', '30000')
      await sheet().getByRole('checkbox').check()
      await tap('Start')
      await closed()
      await see('₹20,000')
      const db = await load()
      assert.deepEqual([db.opening, db.plans[0].budget, db.rates[0].salary], [2000000, 3000000, 5000000])
      assert.deepEqual([db.rows, db.bills, db.goals], [[], [], []])
      await p.reload()
      await see('₹20,000')
      await go('Activity')
      assert.equal(await p.locator('.activity-list .entry').count(), 0)
    },
  },

  // Late on the 27th with ₹100 for the four days until payday. The limit of ₹20,000 is not money they have.
  'little-until-payday': {
    ledger: null,
    async run({ p, fill, tap, click, sheet, see, go, closed, load }) {
      await sheet().getByText('Start with your numbers').waitFor()
      await fill('Money you have now', '100')
      await fill('Monthly salary', '30000')
      await fill('Monthly spending limit', '20000')
      // Payday was the 1st, so this month's salary is in what is left.
      assert.ok(await sheet().getByRole('checkbox').isChecked())
      await tap('Start')
      await closed()
      assert.equal((await load()).included, '2026-12')
      assert.match(await p.locator('.home-hero').innerText(), /You can spend\s+₹25\s+a day until payday/)
      await see('Your money decides, not your limit')
      await click(/^How it works/)
      await sheet().getByText('You have less than that, so your money decides:').waitFor()
      await sheet().getByText('Yours until payday').waitFor()
      await tap('Got it')
      await closed()
      await go('Plan')
      await see('Your money only allows ₹25 a day until payday.')
    },
  },

  // Nothing is filled in for someone who starts without any numbers.
  'empty-account': {
    ledger: null,
    async run({ p, tap, click, see, go, closed, load }) {
      await tap('Fill this in later')
      await closed()
      await see('Three numbers and you’re set')
      const db = await load()
      assert.deepEqual([db.opening, db.rows, db.bills, db.plans, db.rates], [0, [], [], [], []])
      for (const name of ['Home', 'Activity', 'Plan', 'Reports']) {
        await go(name)
        await p.waitForTimeout(400)
        const words = await p.locator('main').innerText()
        assert.doesNotMatch(words, /₹[1-9]|sample data|\bdemo\b/i, name)
      }
      await go('Home')
      await click('Add an expense')
      await p.locator('dialog[open] .entry-form').waitFor()
    },
  },

  // It has been a while since the password was typed, and this puts a whole ledger in the place of another.
  'needs-the-password': {
    hash: '#Profile',
    async run({ p, click, tap, fill, sheet, see, closed, load, signedInLongAgo }) {
      await signedInLongAgo()
      const erase = async () => {
        await tap('Erase everything and start again')
        await tap('Erase everything')
        await sheet().getByText('Confirm it’s you').waitFor()
      }
      await click(/^Backup/)
      await erase()
      await fill('Password', 'not the password')
      await tap('Continue')
      await sheet().getByText('Email or password is incorrect.').waitFor()
      await p.keyboard.press('Escape')
      await sheet().getByText('Nothing was changed.').waitFor()
      assert.equal((await load()).rows.length, book().rows.length)
      await tap('Erase everything')
      await fill('Password', owner.password)
      await tap('Continue')
      await see('Everything is erased.')
      await closed()
      assert.deepEqual((await load()).rows, [])
    },
  },

  'start-again': {
    hash: '#Profile',
    async run({ click, tap, sheet, see, closed, load }) {
      await click(/^Backup/)
      await tap('Erase everything and start again')
      await sheet().getByText('Then you start from nothing.').waitFor()
      assert.equal((await load()).rows.length, book().rows.length)
      await tap('Erase everything')
      await closed()
      await see('Everything is erased.')
      const db = await load()
      assert.deepEqual([db.opening, db.rows, db.bills, db.goals], [0, [], [], []])
      await click('Undo')
      await see('Change undone.')
      assert.equal((await load()).rows.length, book().rows.length)
    },
  },

  profile: {
    hash: '#Profile',
    async run({ p, click, tap, fill, see, closed, ask, origin }) {
      await click('Edit')
      await fill('Name', 'Another Name')
      await tap('Save')
      await closed()
      assert.equal((await ask('/me')).name, 'Another Name')
      await click(/^Password/)
      const next = p.locator('dialog[open]').getByRole('button', { name: 'Continue' })
      assert.ok(await next.isDisabled())
      await fill('New password', 'made-up words here')
      await next.click()
      await fill('Current password', owner.password)
      await tap('Change password')
      // A new password ends every sign-in, this one too.
      await p.waitForURL('**/account/login**')
      const kept = () => p.evaluate(() => JSON.stringify([localStorage, sessionStorage]))
      assert.doesNotMatch(await kept(), /made-up/)
      await p.getByLabel('Email').fill(owner.email)
      await p.getByLabel('Password', { exact: true }).fill('made-up words here')
      await click('Sign in')
      await p.locator('main').waitFor()
      await click('Your profile')
      await see('Another Name')
      await click('Sign out')
      await p.waitForURL('**/account/login**')
      assert.doesNotMatch(await kept(), /amount|rows/)
      // Going back does not show the figures again.
      await p.goto(origin + '/#Home')
      await p.waitForURL('**/account/login**')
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
      const smaller = { ...saved, rows: saved.rows.filter((row) => row.type === 'expense').slice(0, 5) }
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

  'after-an-update': {
    async run({ p, click, see, errors }) {
      // A new version is online, so the files of the one in this tab are gone.
      const gone = '**/assets/ChatPage-*.js'
      await p.route(gone, (route) => route.fulfill({ status: 404 }))
      await p.reload()
      await click('Ask')
      await see('Something went wrong')
      await p.unroute(gone)
      await click('Try again')
      await p.getByLabel('Ask a question').waitFor()
      // React reports what the page was able to catch.
      errors.length = 0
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
