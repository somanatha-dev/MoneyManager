// The stack of bills: paying, skipping, pausing, resuming and changing schedules.
import assert from 'node:assert/strict'
import { book, desktop, run } from './harness.mjs'

const hash = '#Bills'
const order = (p) =>
  p.evaluate(() =>
    [...document.querySelectorAll('.bill-card')]
      .sort((a, b) => a.style.getPropertyValue('--pos') - b.style.getPropertyValue('--pos'))
      .map((card) => card.querySelector('h2').textContent)
  )
// The moved card is at rest and the new front card has faded in.
const settled = (p) =>
  p.waitForFunction(() => {
    const name = document.querySelector('.bill-card:not([data-back]) h2')
    return !document.querySelector('.bill-card[data-phase]') && name?.checkVisibility({ visibilityProperty: true })
  })
/** The bill in front. Its name fades in, and until then a page has no text there, however fast the server was. */
async function front(p) {
  await settled(p)
  return p.locator('.bill-card:not([data-back]) h2').innerText()
}
const paid = (db) => db.rows.filter((row) => row.bill)

// The same steps must hold with and without movement.
const skip = (motion) => ({
  hash,
  motion,
  async run({ p, click, see, load }) {
    const before = await order(p)
    assert.equal(before[0], 'Home Wi-Fi')
    await click('Skip once')
    await see('Home Wi-Fi skipped once.')
    await settled(p)
    assert.deepEqual(await order(p), [...before.slice(1), before[0]])
    assert.equal((await load()).bills[0].changes['2026-12-29'].skip, true)
    await click('Undo')
    assert.equal(await front(p), 'Home Wi-Fi')
    assert.ok(!(await load()).bills[0].changes['2026-12-29'])
  },
})

run({
  skip: skip('reduce'),
  'skip-moving': skip('no-preference'),

  pay: {
    hash,
    motion: 'no-preference',
    async run({ p, click, tap, see, sheet, load }) {
      await click('Mark as paid')
      await sheet().getByText('stays the same').waitFor()
      // The stamp is gone again after a second, so somebody has to be looking before the button is pressed.
      await Promise.all([p.locator('.stamp').waitFor(), tap('Mark ₹799 as paid')])
      assert.equal(await front(p), 'Electricity')
      assert.equal((await order(p)).at(-1), 'Home Wi-Fi')
      const [row] = paid(await load())
      assert.deepEqual([row.amount, row.bill.due], [79900, '2026-12-29'])
      await click('Paid')
      await see('Was due 29 Dec 2026')
      // Each month says its name and what it came to, and each date its month.
      assert.equal(await p.locator('.month-head').first().innerText(), 'December\n₹799')
      assert.match(await p.locator('.bill-list .row .day-stamp').first().innerText(), /^DEC\n27\n/)
      await click('Undo')
      assert.equal(paid(await load()).length, 0)
      assert.equal(await front(p), 'Home Wi-Fi')
    },
  },

  'pay-from-home': {
    async run({ p, click, sheet, tap, closed, load }) {
      await click('Mark Home Wi-Fi as paid')
      await sheet().getByLabel('Amount paid').fill('850')
      await tap('A day earlier')
      await tap('Mark ₹850 as paid')
      await closed()
      const [row] = paid(await load())
      assert.deepEqual([row.amount, row.date], [85000, '2026-12-26'])
      await p.reload()
      assert.equal(paid(await load()).length, 1)
    },
  },

  'pause-and-resume': {
    hash,
    async run({ p, click, tap, see, closed, load }) {
      const status = async () => (await load()).bills.filter((b) => b.name === 'Home Wi-Fi').map((b) => b.status)
      await click('Pause')
      await see('Home Wi-Fi paused.')
      assert.equal((await order(p)).at(-1), 'Home Wi-Fi')
      assert.deepEqual(await status(), ['paused'])
      // The paused card can be brought forward and resumed from either button.
      await click('Previous bill')
      assert.equal(await front(p), 'Home Wi-Fi')
      await p.locator('.bill-sides').getByText('Resume').click()
      await see('Nothing is added for the time it was paused.')
      await tap('A day later')
      await tap('Resume')
      await closed()
      assert.deepEqual(await status(), ['ended', 'active'])
      assert.equal((await load()).bills.at(-1).start, '2026-12-30')
      await see('Home Wi-Fi is back on.')
    },
  },

  'resume-elsewhere': {
    hash,
    async run({ p, click, tap, closed, load }) {
      await click('Pause')
      await p.locator('.bill-list').getByText('Paused').waitFor()
      await click('Resume', p.locator('.bill-list'))
      await tap('Resume')
      await closed()
      assert.equal((await load()).bills.at(-1).status, 'active')
      await click('Schedules')
      const toggle = p.getByRole('switch', { name: 'Electricity schedule' })
      await toggle.click()
      assert.equal(await toggle.getAttribute('aria-checked'), 'false')
      await toggle.click()
      await tap('Resume')
      await closed()
      assert.equal(await toggle.getAttribute('aria-checked'), 'true')
    },
  },

  browse: {
    hash,
    async run({ p, click }) {
      const names = await order(p)
      await click('Next bill')
      assert.equal(await front(p), names[1])
      const box = await p.locator('.bill-stack').boundingBox()
      const y = box.y + box.height / 3
      await p.mouse.move(box.x + 200, y)
      await p.mouse.down()
      await p.mouse.move(box.x + 90, y, { steps: 4 })
      await p.mouse.up()
      assert.equal(await front(p), names[2])
      // Only the card in front takes focus.
      const reachable = await p.evaluate(
        () =>
          [...document.querySelectorAll('.bill-card[data-back] button')].filter((b) =>
            b.checkVisibility({ visibilityProperty: true })
          ).length
      )
      assert.equal(reachable, 0)
    },
  },

  'move-one-date': {
    hash,
    async run({ p, click, tap, closed, load }) {
      const days = async () =>
        (await p.locator('.bills-sheet .row').filter({ hasText: 'Home Wi-Fi' }).allInnerTexts()).map((text) =>
          Number(text.match(/\d+/)[0])
        )
      // Whole months, so that each one comes to what it says.
      assert.deepEqual(await days(), [29, 29, 28])
      await click('Edit')
      await tap('A day later')
      await tap('Just this one')
      await tap('Save')
      await closed()
      // Only December moves. The others keep their usual day.
      assert.deepEqual(await days(), [30, 29, 28])
      assert.equal((await load()).bills[0].changes['2026-12-29'].due, '2026-12-30')
    },
  },

  'change-one-or-all': {
    hash,
    async run({ click, tap, fill, closed, load }) {
      const wifi = async () => (await load()).bills.filter((b) => b.name.includes('Wi-Fi'))
      await click('Edit')
      await fill('Amount', '899')
      await tap('Just this one')
      await tap('Save')
      await closed()
      let bills = await wifi()
      assert.deepEqual([bills.length, bills[0].amount, bills[0].changes['2026-12-29'].amount], [1, 79900, 89900])
      await click('Edit')
      await fill('Amount', '999')
      await tap('Every one from now')
      await tap('Save')
      await closed()
      bills = await wifi()
      assert.equal(bills.at(-1).amount, 99900)
      assert.equal(bills.at(-1).status, 'active')
      await click('Edit')
      await tap('Stop this bill for good')
      await tap('Stop it')
      await closed()
      assert.ok((await wifi()).every((b) => b.status === 'ended'))
    },
  },

  'add-bill': {
    hash,
    size: desktop,
    async run({ p, click, tap, fill, sheet, closed, see, load }) {
      await click('Add a bill')
      await fill('Name', 'Gym')
      await sheet().getByText('The icon follows the name').waitFor()
      await tap('Add bill')
      await sheet().getByText('Enter the amount').waitFor()
      await fill('Bill amount', '1500')
      await sheet().getByLabel('First due').fill('2027-01-31')
      await sheet().getByText('Then 28 Feb, 31 Mar').waitFor()
      await tap('Add bill')
      await closed()
      await see('Gym added.')
      assert.equal((await load()).bills.at(-1).name, 'Gym')
      await click('Schedules')
      await p.locator('.bill-list').getByText('Gym').waitFor()

      // A refill has no date and stays in the stack until it is recorded.
      await click('Add a bill')
      await tap('LPG cylinder')
      await fill('Name', 'Refill gas')
      await tap('Add bill')
      await closed()
      const refill = (await load()).bills.at(-1)
      assert.deepEqual([refill.interval, refill.start], [null, ''])
    },
  },

  'use-an-existing-expense': {
    ledger: (() => {
      const row = { id: 'typed', type: 'expense', date: '2026-12-26', time: '10:00', amount: 79900 }
      return { ...book(), rows: [...book().rows, { ...row, cat: 'house', level: 0, note: 'Home Wi-Fi' }] }
    })(),
    hash,
    async run({ click, tap, sheet, closed, load }) {
      const count = (await load()).rows.length
      await click('Mark as paid')
      await sheet().getByText('This may already be recorded').waitFor()
      await tap('I already added this expense')
      await tap(/^Home Wi-Fi/)
      await tap('Link this expense')
      await closed()
      const db = await load()
      assert.equal(db.rows.length, count)
      assert.equal(db.rows.find((row) => row.id === 'typed').bill.due, '2026-12-29')
    },
  },

  'paid-once': {
    hash,
    async run({ p, click, sheet, load }) {
      await click('Mark as paid')
      await sheet()
        .getByRole('button', { name: 'Mark ₹799 as paid' })
        .evaluate((button) => {
          button.click()
          button.click()
        })
      await settled(p)
      assert.equal(paid(await load()).length, 1)
    },
  },

  history: {
    hash,
    async run({ click, tap, sheet, closed, load }) {
      await click('Mark as paid')
      await tap('Mark ₹799 as paid')
      await closed()
      await click('Previous bill')
      await click('History')
      await sheet().getByText('Paid early').waitFor()
      await tap('Skip 29 Jan 2027')
      assert.equal((await load()).bills[0].changes['2027-01-29'].skip, true)
    },
  },
})
