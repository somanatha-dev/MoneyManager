// Adding, editing and reading everyday entries.
import assert from 'node:assert/strict'
import { recentCategories } from '../../src/domain/categories.js'
import { book, desktop, run } from './harness.mjs'

const rows = (db, amount) => db.rows.filter((row) => row.amount === amount)

run({
  // One tap on Home chooses the category. The keypad and one more tap finish the entry.
  'add-from-home': {
    async run({ p, click, sheet, tap, closed, see, load }) {
      const first = p.locator('.home-money .strip button').first()
      const name = (await first.innerText()).trim()
      await first.click()
      await sheet().locator('.token').getByText(name).waitFor()
      for (const key of ['1', '2', '1']) await tap(key)
      await p.locator('.key.save').click()
      await closed()
      await see(`${name}, ₹121`)
      const [row] = rows(await load(), 12100)
      assert.equal(row.date, '2026-12-27')
      await click('Undo')
      assert.equal(rows(await load(), 12100).length, 0)
    },
  },

  // A new kind of spending gets its own category and icon, and is offered from then on.
  'new-category': {
    async run({ p, click, sheet, tap, closed, load }) {
      const what = () => sheet().getByLabel('What was it for?')
      await click('Add an entry')
      await tap('4')
      await tap('5')
      await tap('0')
      await what().fill('toys')
      await sheet().getByText('New category', { exact: true }).waitFor()
      await tap('Use Toys')
      assert.match(await sheet().locator('.token').innerText(), /Toys/)
      await p.locator('.key.save').click()
      await closed()
      let db = await load()
      const toys = db.cats.find((cat) => cat.name === 'Toys')
      assert.equal(toys.icon, 'toy')
      assert.equal(rows(db, 45000)[0].cat, toys.id)

      await click('Add an entry')
      await tap('9')
      await what().fill('toys')
      await sheet().getByText('You already have this. 1 entry').waitFor()
      await what().press('Enter')
      await p.locator('.key.save').click()
      await closed()
      db = await load()
      assert.equal(db.cats.filter((cat) => cat.name === 'Toys').length, 1)
      assert.equal(rows(db, 900)[0].cat, toys.id)
    },
  },

  'known-word': {
    async run({ p, click, sheet, tap, closed, load }) {
      await click('Add an entry')
      await tap('8')
      await tap('0')
      await sheet().getByLabel('What was it for?').fill('auto')
      await sheet().getByText('You already have this.').waitFor()
      await sheet().getByText('Use it').click()
      await sheet().getByLabel('Note').fill('Auto to the station')
      await p.locator('.key.save').click()
      await closed()
      const [row] = rows(await load(), 8000)
      assert.deepEqual([row.cat, row.note], ['car', 'Auto to the station'])
    },
  },

  // The five categories follow the number of entries, highest first.
  'last-used-first': {
    async run({ p, click, sheet, load }) {
      await click('Add an entry')
      const places = () => sheet().locator('.top-categories button').allInnerTexts()
      const shown = await places()
      assert.deepEqual(
        shown.map((name) => name.trim()),
        recentCategories(await load()).map(({ name }) => name)
      )
      await p.keyboard.press('Alt+2')
      assert.equal((await sheet().locator('.token').innerText()).trim(), shown[1].trim())
      // Used again, but none moves below a finger while the form is open.
      await sheet().getByLabel('Amount', { exact: true }).fill('30')
      await click(shown.at(-1).trim(), sheet().locator('.top-categories'))
      await click('Save and next')
      await sheet().locator('.receipt').waitFor()
      assert.deepEqual(await places(), shown)
      await click('Close')
      await sheet().waitFor({ state: 'detached' })
      await click('Add an entry')
      assert.deepEqual(await places(), [shown.at(-1), ...shown.slice(0, -1)])
    },
  },

  // Nothing of the form is behind the keys or below the edge, and the cursor says where the keys write.
  'everything-in-reach': {
    async run({ p, click, sheet }) {
      const fits = () =>
        sheet()
          .locator('.sheet-body')
          .evaluate((body) => body.scrollHeight - body.clientHeight)
      const cursor = () =>
        sheet()
          .locator('.big-amount')
          .evaluate((amount) => getComputedStyle(amount, '::after').display)
      const key = () => sheet().locator('.key').first().boundingBox()
      for (const size of [
        { width: 412, height: 917 },
        { width: 390, height: 844 },
        { width: 360, height: 740 },
      ]) {
        await p.setViewportSize(size)
        await click('Add an entry')
        const before = await key()
        assert.ok((await fits()) <= 1, size.height + ' fits')
        const field = await sheet().getByLabel('How necessary was it?').boundingBox()
        assert.ok(field.y + field.height <= before.y, size.height + ' shows how necessary it was')
        assert.notEqual(await cursor(), 'none')
        await sheet().getByLabel('What was it for?').focus()
        assert.equal(await cursor(), 'none')
        await click('Close')
        await sheet().waitFor({ state: 'detached' })
      }
    },
  },

  'missing-parts': {
    async run({ p, click, sheet, load }) {
      await click('Add an entry')
      await p.locator('.key.save').click()
      await sheet().getByText('Enter a positive amount').waitFor({ state: 'attached' })
      await sheet().getByLabel('Amount', { exact: true }).fill('50')
      await p.locator('.key.save').click()
      await sheet().getByText('Say what it was for.').waitFor({ state: 'attached' })
      assert.equal((await load()).rows.length, book().rows.length)
    },
  },

  // The warning has to be on screen, not behind the keypad.
  'same-again-on-a-phone': {
    async run({ p, click, tap, sheet, load }) {
      const twin = book().rows.find((row) => row.type === 'expense' && row.date === '2026-12-27')
      const { name } = book().cats.find((cat) => cat.id === twin.cat)
      await click('Add an entry')
      await sheet()
        .getByLabel('Amount', { exact: true })
        .fill(String(twin.amount / 100))
      await click(name, sheet().locator('.top-categories'))
      await p.locator('.key.save').click()
      const warning = sheet().getByText('The same amount is already here')
      await warning.waitFor()
      const [box, keypad] = await Promise.all([warning.boundingBox(), sheet().locator('.keypad').boundingBox()])
      assert.ok(box.y + box.height <= keypad.y, 'the warning is above the keypad')
      assert.equal((await load()).rows.length, book().rows.length)
      await tap('Delete')
      await warning.waitFor({ state: 'hidden' })
    },
  },

  'several-and-twice': {
    size: desktop,
    async run({ click, fill, sheet, tap, closed, load }) {
      await click('Add an entry')
      await fill('Amount', '9.50')
      await sheet().locator('.top-categories button').first().click()
      await tap('Save and add another')
      await sheet().locator('.receipt').getByText('₹9.50').waitFor()
      assert.equal(await sheet().getByLabel('Amount', { exact: true }).inputValue(), '')
      await fill('Amount', '9.50')
      await sheet().locator('.top-categories button').first().click()
      await tap('Save')
      await sheet().getByText('Save anyway if you paid twice').waitFor()
      await tap('Save anyway')
      await closed()
      assert.equal(rows(await load(), 950).length, 2)
    },
  },

  // The commas of India come by themselves, and the cursor stays where somebody types.
  'commas-while-typing': {
    async run({ p, click, sheet, tap, closed, load }) {
      await click('Add an entry')
      const amount = sheet().getByLabel('Amount', { exact: true })
      await amount.pressSequentially('1234567')
      assert.equal(await amount.inputValue(), '12,34,567')
      // In the middle: behind the 2, and then a key that only meets a comma.
      await amount.evaluate((field) => field.setSelectionRange(2, 2))
      await p.keyboard.type('9')
      assert.equal(await amount.inputValue(), '1,29,34,567')
      await p.keyboard.press('ArrowRight')
      await p.keyboard.press('Backspace')
      assert.equal(await amount.inputValue(), '12,34,567')
      await p.keyboard.press('End')
      await p.keyboard.type('.5')
      assert.equal(await amount.inputValue(), '12,34,567.5')
      await sheet().locator('.top-categories button').first().click()
      await tap('Save')
      await closed()
      assert.equal(rows(await load(), 123456750).length, 1)
    },
  },

  'one-line': {
    size: desktop,
    async run({ p, see, load }) {
      const line = p.getByLabel('Add an expense on one line')
      await line.fill('1,250 cricket bat')
      await p.locator('.quick-add').getByText('Cricket bat').waitFor()
      await line.press('Enter')
      await see('Cricket bat, ₹1,250')
      const db = await load()
      const [row] = rows(db, 125000)
      assert.equal(db.cats.find((cat) => cat.id === row.cat).icon, 'ball')
      assert.equal(await line.inputValue(), '')
      await line.fill('60 auto')
      await line.press('Enter')
      await see('₹60')
      assert.equal(rows(await load(), 6000)[0].cat, 'car')
      // A sentence gives a category the name of the thing, and is never the name itself.
      await line.fill('I bought a top for rs 700')
      await line.press('Enter')
      await see('Top, ₹700')
      const before = (await load()).cats.length
      await line.fill('I bought some things too much for rs 900')
      await line.press('Enter')
      const sheet = p.locator('dialog[open]')
      await sheet.locator('.top-categories button').first().click()
      await sheet.getByRole('button', { name: 'Save', exact: true }).click()
      await see('₹900')
      const after = await load()
      assert.equal(rows(after, 90000)[0].note, 'I bought some things too much for rs')
      assert.equal(after.cats.length, before)
      assert.equal(await line.inputValue(), '')
    },
  },

  'edit-copy-delete': {
    async run({ p, go, click, tap, fill, see, closed, load }) {
      const list = p.locator('.activity-list')
      await go('Activity')
      await click(/Ice cream/, list)
      await fill('Amount', '250')
      await p.locator('.key.save').click()
      await closed()
      await see('Updated.')
      assert.equal((await load()).rows.find((row) => row.note === 'Ice cream').amount, 25000)
      await click(/Ice cream/, list)
      await tap('Copy')
      await p.locator('dialog[open]').last().locator('.key.save').click()
      await see('The same amount is already here')
      await click('Save anyway')
      await p.waitForTimeout(100)
      assert.equal((await load()).rows.filter((row) => row.note === 'Ice cream').length, 2)
      await p.goto(p.url())
      await p.reload()
      await click(/Ice cream/, list)
      await tap('Delete')
      await p.locator('dialog[open] .danger').click()
      await closed()
      assert.equal((await load()).rows.filter((row) => row.note === 'Ice cream').length, 1)
      await click('Undo')
      assert.equal((await load()).rows.filter((row) => row.note === 'Ice cream').length, 2)
    },
  },

  'day-check': {
    ledger: { ...book(), reviewed: {} },
    async run({ p, go, sheet, click, tap, closed, load }) {
      await go('Activity')
      await p.locator('.calendar .day').nth(3).click()
      await sheet()
        .getByText(/Is anything missing|Did you spend/)
        .waitFor()
      await tap(/That’s everything|Nothing spent/)
      await closed()
      assert.equal((await load()).reviewed['2026-12-04'], true)
      // A new entry on a finished day opens it again.
      await click('Add an entry')
      await tap(/^4 Dec|Fri|Today|Dec/)
      await sheet().getByLabel('Date').fill('2026-12-04')
      await sheet().getByLabel('Amount', { exact: true }).fill('33')
      await sheet().locator('.top-categories button').first().click()
      await p.locator('.key.save').click()
      await closed()
      assert.ok(!(await load()).reviewed['2026-12-04'])
    },
  },

  filters: {
    size: desktop,
    async run({ p, go, click, see }) {
      const search = () => p.getByLabel('Search entries')
      await go('Activity')
      await click('Filters')
      await search().fill('ice cream')
      await see('1 entry')
      assert.equal(await p.locator('.activity-list .entry').count(), 1)
      await click('Clear all')
      await p.getByLabel('How necessary').selectOption({ label: 'Unnecessary' })
      await see('entries, ₹')
      await click('All')
      await click('Search')
      await p.locator('dialog[open]').getByLabel('Search entries').fill('250')
      await p.locator('dialog[open] .entry').first().waitFor()
    },
  },

  'write-failure': {
    async run({ p, click, sheet, load }) {
      await click('Add an entry')
      await sheet().getByLabel('Amount', { exact: true }).fill('500')
      await sheet().locator('.top-categories button').first().click()
      await p.evaluate(() => {
        window.write = Storage.prototype.setItem
        Storage.prototype.setItem = () => {
          throw Error('full')
        }
      })
      await p.locator('.key.save').click()
      await sheet().getByText('Could not save').waitFor()
      assert.equal(rows(await load(), 50000).length, 0)
      await p.evaluate(() => (Storage.prototype.setItem = window.write))
      await p.locator('.key.save').click()
      await p.locator('dialog[open]').waitFor({ state: 'hidden' })
      assert.equal(rows(await load(), 50000).length, 1)
    },
  },

  // A change is on screen at once, waits in the browser, and is in the database exactly once afterwards.
  'without-a-connection': {
    async run({ p, context, click, sheet, see, gone, closed, load }) {
      const add = async (amount) => {
        await click('Add an entry')
        await sheet().getByLabel('Amount', { exact: true }).fill(amount)
        await sheet().locator('.top-categories button').first().click()
        await p.locator('.key.save').click()
        await closed()
      }
      await context.setOffline(true)
      await add('71')
      await add('72')
      await see('₹72')
      await see('Not connected.')
      await context.setOffline(false)
      const db = await load()
      assert.deepEqual([rows(db, 7100).length, rows(db, 7200).length], [1, 1])
      await gone('Not connected.')
      await p.reload()
      await p.locator('main').waitFor()
      assert.equal((await load()).rows.length, book().rows.length + 2)
    },
  },

  // Saving does not wait for the server, and a page that was open before is there at once.
  'nothing-waits': {
    async run({ p, click, go, sheet, closed, load }) {
      let release
      const held = new Promise((done) => (release = done))
      await p.route('**/api/v1/entries', async (route) => {
        await held
        await route.continue()
      })
      await click('Add an entry')
      await sheet().getByLabel('Amount', { exact: true }).fill('73')
      await sheet().locator('.top-categories button').first().click()
      await p.locator('.key.save').click()
      await closed()
      await go('Activity')
      await p.locator('.activity-list').getByText('₹73').first().waitFor()
      release()
      assert.equal(rows(await load(), 7300).length, 1)
      const asked = []
      p.on('request', (request) => request.url().includes('/api/') && asked.push(request.url()))
      for (const name of ['Plan', 'Reports', 'Home', 'Activity']) {
        await go(name)
        assert.equal(await p.locator('.app').getAttribute('data-page'), name)
      }
      assert.deepEqual(asked, [])
    },
  },

  'two-tabs': {
    async run({ p, context, click, sheet, load }) {
      const second = await context.newPage()
      await second.goto(p.url())
      await second.getByRole('button', { name: 'Add an entry' }).filter({ visible: true }).click()
      const add = async (page, amount) => {
        await page.locator('dialog[open]').getByLabel('Amount', { exact: true }).fill(amount)
        await page.locator('.top-categories button').first().click()
        await page.locator('.key.save').click()
      }
      await click('Add an entry')
      await add(p, '71')
      await sheet().waitFor({ state: 'hidden' })
      await load()
      // The second tab does not know about it yet. Its entry goes after the other one.
      await add(second, '72')
      await second.locator('dialog[open]').waitFor({ state: 'hidden' })
      await second.waitForFunction(() => !Object.keys(sessionStorage).some((name) => name.includes('waiting')))
      const db = await load()
      assert.deepEqual([rows(db, 7100).length, rows(db, 7200).length], [1, 1])
    },
  },

  loan: {
    async run({ p, go, click, tap, fill, see, load }) {
      await go('Plan')
      await click('Record a repayment')
      await fill('Amount', '500')
      await p.locator('.key.save').click()
      await see('₹500')
      const row = (await load()).rows.at(-1)
      assert.deepEqual([row.type, row.amount], ['repay', 50000])
      await click(/left to pay/)
      await see('Repayments')
      await tap('Close')
    },
  },
})
