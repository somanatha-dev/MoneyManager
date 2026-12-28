// Run against the local Vite server in fresh browser contexts. Playwright is test-only.
import { createRequire } from 'node:module'
import process from 'node:process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const require = createRequire(import.meta.url)
// Both themes share one layout. MONEY_THEME=dark runs the same journeys in the dark theme.
// MONEY_URL points the checks at another server.
const dark = process.env.MONEY_THEME === 'dark'
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright')
const assert = require('node:assert/strict'),
  url = process.env.MONEY_URL || 'http://127.0.0.1:5173/',
  out = mkdtempSync(join(tmpdir(), 'money-checks-')) + '/'
async function main() {
  const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined })
  try {
    async function setup(width, height) {
      const ctx = await b.newContext({
        viewport: { width, height },
        isMobile: width < 721,
        hasTouch: width < 721,
      })
      const p = await ctx.newPage()
      p.setDefaultTimeout(10000)
      // Concurrent Vite page loads can be slower than interactions on a loaded page.
      p.setDefaultNavigationTimeout(45000)
      const errors = []
      p.on('pageerror', (e) => {
        console.error(e.message)
        errors.push(e.message)
      })
      const btn = (name, root = p) =>
          root.getByRole('button', { name, exact: typeof name === 'string' }).first(),
        click = async (name, root) => btn(name, root).click()
      const nav = (name) => click(name, p.locator('nav:visible')),
        d = () => p.locator('dialog[open]').last(),
        esc = async () => {
          const active = await d().elementHandle()
          await p.keyboard.press('Escape')
          await active.waitForElementState('hidden')
        }
      const shot = async (n) => {
        await p.waitForTimeout(300)
        await p.screenshot({ path: out + n + '.png' })
      }
      await p.goto(url)
      await p.locator('main').waitFor()
      await p.evaluate(() => document.fonts.ready)
      // Phones keep the theme control in the workspace menu, so press the shared button from script.
      if (dark) {
        await p.evaluate(() => document.querySelector('.header-theme').click())
        // The browser commits a theme change asynchronously during the crossfade.
        await p.waitForFunction(
          () => document.documentElement.dataset.theme === 'dark' &&
            !('recolouring' in document.documentElement.dataset)
        )
      }
      return { p, click, btn, nav, d, esc, shot, errors }
    }
    const prefix = 'moneymanager:salary:1:'
    async function journey(label, run, w = 390) {
      const ctx = await setup(w, w === 390 ? 844 : 900)
      let { p, click, d } = ctx
      async function get(name = 'demo') {
        return p.evaluate((k) => JSON.parse(localStorage.getItem(k)), prefix + name)
      }
      async function set(data, name = 'demo') {
        return p.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [prefix + name, data])
      }
      async function sample() {
        return p.evaluate(async () => {
          const m = await import('/src/domain/model.js')
          return m.sample()
        })
      }
      const check = async (s) =>
        assert.ok((await p.locator('body').innerText()).includes(s), s + ' missing')
      const input = async (name, v) => d().getByLabel(name, { exact: true }).fill(v)
      const save = async (name) => {
        await click(name, d())
        await p.waitForTimeout(100)
      }
      try {
        await run({ ...ctx, get, set, sample, check, input, save })
        assert.deepEqual(ctx.errors, [])
        console.log('PASS', label)
      } catch (e) {
        console.log(
          'FAIL',
          label,
          e.message.slice(0, 450),
          (await p.locator('body').innerText()).slice(-500)
        )
        await p.screenshot({ path: out + 'failure-' + label + '.png' })
        process.exitCode = 1
      } finally {
        await p.context().close()
      }
    }
    const wifi = async ({ p, click, save, get, check, shot }) => {
      await click(/Home Wi-Fi/)
      await save(/Record ₹799/)
      await check('₹3,201')
      await check('₹19,201')
      await check('₹13,000')
      await shot('paid')
      await p.reload()
      assert.equal((await get()).rows.filter((r) => r.bill).length, 1)
      await click(p.viewportSize().width < 721 ? 'All bills' : 'View all')
      await check('29 Jan 2027')
      await click('Paid')
      await check('Paid 27 Dec')
    }
    await Promise.all([
      journey('wifi', wifi),
      journey('new-wifi', async ({ p, click, save, set, get, check, sample, input }) => {
        const db = await sample()
        await set(db)
        await p.reload()
        await click('Add bill')
        await click('Wi-Fi')
        await input('Bill name', 'New Wi-Fi')
        await input('First due date', '2026-12-29')
        await input('Bill amount', '799')
        await save('Save schedule')
        await check('₹4,000')
        await click(/New Wi-Fi/)
        await save(/Record ₹799/)
        await check('₹3,201')
        await click('Undo')
        await p.reload()
        await check('₹4,000')
        assert.deepEqual((await get()).rows, JSON.parse(JSON.stringify(db.rows)))
        assert.equal((await get()).bills.length, 1)
      }),
      journey(
        'electric',
        async ({ p, click, save, get, check, input, d, shot }) => {
          await click(/Electricity/)
          await input('Amount paid', '1346')
          await p.evaluate(() => {
            window.write = Storage.prototype.setItem
            Storage.prototype.setItem = () => {
              throw Error()
            }
          })
          await save('Record ₹1,346')
          await check('Could not save')
          assert.equal(await get(), null)
          await shot('error')
          await p.evaluate(() => (Storage.prototype.setItem = window.write))
          await save('Record ₹1,346')
          await check('₹2,654')
          await check('₹18,654')
          await click(p.viewportSize().width < 721 ? 'All bills' : 'View all')
          await click('Paid')
          await click(/Electricity/)
          await input('Amount', '1450')
          await save('Save changes')
          await check('₹1,450')
          await click(/Electricity/)
          await click('Delete entry', d())
          await save('Confirm delete')
          await click('Upcoming')
          await check('₹1,200')
          await click('Undo')
          await click('Paid')
          await check('₹1,450')
        },
        1440
      ),
      journey('link', async ({ p, click, save, get, sample, check, d }) => {
        const before = await sample()
        await click(/Home Wi-Fi/)
        await click('Link existing expense', d())
        await click(/Ice cream/, d())
        await save('Confirm link')
        await p.reload()
        await check('₹4,000')
        await check('₹20,000')
        let a = await get()
        assert.equal(a.rows.length, before.rows.length)
        assert.equal(a.rows.find((r) => r.bill).id, before.rows.find((r) => r.note === 'Ice cream').id)
        await click(p.viewportSize().width < 721 ? 'All bills' : 'View all')
        await click('Paid')
        await click(/Home Wi-Fi/)
        await click('Duplicate entry', d())
        await save(/Save ₹150/)
        await save('Save anyway')
        assert.equal((await get()).rows.filter((r) => r.bill).length, 1)
      }),
      journey('personal', async ({ p, click, save, get, input, nav, check, d }) => {
        await click('Start with my own numbers')
        await input('Opening cash', '20000')
        await d().getByRole('checkbox').check()
        await d().locator('summary').first().click()
        await input('Take-home', '50000')
        await save('Start tracking')
        await check('₹20,000')
        await nav('Plan')
        await check('Included in opening cash')
        await p.reload()
        assert.equal((await get('personal')).opening, 2000000)
        await click(/Personal workspace settings/)
        await click(/Demo workspace/, d())
        await click('Open my ledger')
        await check('₹20,000')
      }),
    ])
    await Promise.all([
      journey(
        'expenses',
        async ({ p, click, get, save, check, d, input }) => {
          await click('Add entry')
          await input('Amount', '550')
          await click('Vegetables')
          await save('Save + next')
          await check('matching entry')
          await save('Save anyway')
          await click(/Vegetables/)
          await click('Moderate', d())
          await save('Save changes')
          await save('Save anyway')
          assert.ok((await get()).rows.some((r) => r.amount === 55000 && r.level === 1))
          await click('Add entry')
          await input('Amount', '9.50')
          await click('Fruit')
          await save('Save + next')
          await input('Amount', '40')
          await save(/Save ₹40/)
          await check('₹3,400.50')
        },
        1440
      ),
      journey('bills', async ({ p, click, input, save, get, check, d, esc }) => {
        await click(p.viewportSize().width < 721 ? 'All bills' : 'View all')
        await click(/LPG cylinder.*14 Apr/)
        await click('Reschedule this one')
        await input('New due date', '2027-04-18')
        await save('Reschedule this one')
        await check('18 Apr 2027')
        await check('14 Jul 2027')
        await click(/LPG cylinder.*18 Apr/)
        await click('Update invoice amount')
        await input('Invoice amount', '890')
        await save('Update invoice amount')
        await check('₹890')
        await click(/LPG cylinder.*18 Apr/)
        await click('Skip this occurrence')
        await save('Skip this occurrence')
        await click('Schedules')
        await click(/LPG cylinder/)
        await click('Pause')
        await save('Pause')
        await click(/LPG cylinder/)
        await click('Resume')
        await input('Resume on', '2027-03-31')
        await save('Resume')
        await check('31 Mar 2027')
        await click('Add bill')
        await click('LPG cylinder', d())
        await input('Bill name', 'Refill')
        await save('Save schedule')
        await click('Record refill')
        await input('Amount paid', '970')
        await save('Record ₹970')
        assert.equal((await get()).rows.filter((t) => t.bill).length, 1)
      }),
      journey('double', async ({ p, click, get, d, check }) => {
        const second = await p.context().newPage()
        await second.goto(url)
        await second.locator('.bill-row').first().click()
        await click(/Home Wi-Fi/)
        await d()
          .locator('button.primary')
          .evaluate((b) => {
            b.click()
            b.click()
          })
        assert.equal((await get()).rows.filter((r) => r.bill).length, 1)
        await second.locator('dialog button.primary').click()
        await second.waitForTimeout(300)
        assert.match(await second.locator('dialog').innerText(), /changed|updated/)
        assert.equal((await get()).rows.filter((r) => r.bill).length, 1)
      }),
      journey(
        'filters',
        async ({ p, nav, click, check, d, input, esc }) => {
          await nav('Activity')
          await p.getByLabel('Search transactions').pressSequentially('ice cream')
          await check('Ice cream')
          assert.equal(await p.getByLabel('Search transactions').inputValue(), 'ice cream')
          await click('Clear all')
          await nav('Reports')
          await click('Month')
          await click('Priorities')
          await click(/Dining Unnecessary/)
          await check('40%')
          await check('25%')
          await click(/Ice cream/, d())
          await input('Amount', '250')
          await saveChanges()
          await check('₹1,300')
          await esc()
          await click('Month')
          await click('Previous report period')
          await check('30 Nov 2026')
          async function saveChanges() {
            await click('Save changes', d())
            await p.waitForTimeout(200)
          }
        },
        1440
      ),
      journey('privacy', async ({ p, click, nav, check, d }) => {
        await click('Hide amounts')
        for (let name of ['Home', 'Plan', 'Activity', 'Reports', 'Home']) {
          await nav(name)
          const str = await p.locator('body').ariaSnapshot()
          assert.doesNotMatch(str, /₹[\d,]/)
        }
        await click(/Home Wi-Fi/)
        await check('Amounts are hidden')
        await click('Cancel')
        await click('Add entry')
        await d().getByLabel('Amount', { exact: true }).fill('500')
      }),
      journey('corrupt', async ({ p, set, get, check, click, save, input }) => {
        await set({ oops: 1 })
        await p.reload()
        await check('original copy is protected')
        await click('Add entry')
        await input('Amount', '500')
        await click('Fruit')
        await save('Save ₹500')
        assert.deepEqual(await get(), { oops: 1 })
      }),
    ])
    await Promise.all([
      journey('salary', async ({ p, set, get, sample, nav, click, check }) => {
        const db = await sample()
        db.rows = db.rows.filter((r) => r.id !== 's2')
        await set(db)
        await p.reload()
        await nav('Plan')
        await click('Confirm receipt')
        await check('Received ₹50,000')
        assert.equal(
          (await get()).rows.filter((r) => r.type === 'salary' && r.date.startsWith('2026-12')).length,
          1
        )
      }),
      journey('repayment', async ({ p, nav, click, d, get, input, save, check, esc }) => {
        await nav('Plan')
        await click(/Aarav/)
        await click('Record repayment', d())
        await input('Amount', '500')
        await save(/Save ₹500/)
        await check('₹500 left')
        assert.equal((await get()).rows.at(-1).loan, 's0')
        await esc()
        await click(/Investment transfers/)
        await check('Mutual fund SIP')
      }),
      journey('review', async ({ p, sample, get, nav, click, check, d, input, save, set }) => {
        const db = await sample()
        delete db.reviewed['2026-12-04']
        await set(db)
        await p.reload()
        await nav('Activity')
        await p.locator('.calendar-day').nth(3).tap()
        await click('Confirm no spend')
        assert.equal((await get()).reviewed['2026-12-04'], true)
        await p.locator('.calendar-day').nth(26).tap()
        await click(/Ice cream/, d())
        await input('Date', '2026-12-04')
        await save('Save changes')
        let v = await get()
        assert(!v.reviewed['2026-12-04'] && !v.reviewed['2026-12-27'])
      }),
      journey('navigation', async ({ p, click, esc, d, check, nav, shot }) => {
        await click('Add entry')
        await click('Bill', d())
        await click(/Home Wi-Fi/, d())
        await p.goBack()
        await check('Schedule a bill')
        await esc()
        await check('Add entry')
        await esc()
        await click(p.viewportSize().width < 721 ? 'All bills' : 'View all')
        await p.reload()
        await check('Next 7 days')
        await p.goBack()
        await check('Budget left')
        await p.locator('.trace svg').tap({ position: { x: 90, y: 65 } })
        await check('Add missing expense')
        await esc()
        await click('Open report')
        await click('Year')
        await click('Week')
        await click('Custom')
      }),
      journey(
        'keyboard',
        async ({ p, click, esc, check, d, shot }) => {
          await click('Keep exploring')
          const slider = p.getByRole('slider')
          await slider.focus()
          await slider.press('ArrowLeft')
          await slider.press('Enter')
          await check('Review 26 Dec')
          await esc()
          assert(await slider.evaluate((e) => document.activeElement === e))
          await click('Return to today')
          await click('Money flow')
          await click('Priorities')
          await click(/Unnecessary/, p.locator('.chart-card'))
          await click(/Dining/, d())
          await check('40%')
          await check('25%')
          await esc()
          await esc()
          await click('Customise home')
          await click('Reset defaults')
          await click('Apply layout')
          await click(/Nightly review ·/)
          await click('Preview review')
          await check('Add missing expense')
        },
        1440
      ),
      journey('manual', async ({ p, click, input, get, check, save, d }) => {
        await click('Add entry')
        await input('Amount', '799')
        await click('Rent')
        await input('Note', 'Home Wi-Fi')
        await save('Save ₹799')
        await click(/Home Wi-Fi/)
        await check('Possible match')
        await save('Record ₹799')
        await save('Record separate expense')
        assert.equal((await get()).rows.filter((t) => t.amount === 79900).length, 2)
      }),
      journey('fixed', async ({ p, click, input, get, check, save, d }) => {
        await click('Add bill')
        await click('Custom')
        await input('Bill name', 'SIP fee')
        await d().getByLabel('Repeat', { exact: true }).selectOption('custom')
        await input('Repeat every (months)', '5')
        await input('Bill amount', '19.50')
        await save('Save schedule')
        await click(p.viewportSize().width < 721 ? 'All bills' : 'View all')
        await click(/SIP fee/)
        await click('Edit this and future bills')
        await input('Bill amount', '23.50')
        await save('Save schedule')
        await check('₹23.50')
        await click(/SIP fee/)
        await click('End schedule')
        await save('End schedule')
        assert.equal((await get()).bills.at(-1).status, 'ended')
      }),
    ])
    // The header is inert behind a dialog, so these checks press its theme button from script.
    const toggle = (p, times = 1) =>
      p.evaluate((n) => {
        for (let i = 0; i < n; i++) document.querySelector('.header-theme').click()
      }, times)
    const settled = (p) => p.waitForFunction(() => !('recolouring' in document.documentElement.dataset))
    const theme = (p) => p.evaluate(() => document.documentElement.dataset.theme)
    const layout = (p) =>
      p.evaluate(() =>
        [...document.querySelectorAll('header *, main *, dialog[open] *')]
          .filter((e) => !e.closest('svg'))
          .map((e) => {
            const r = e.getBoundingClientRect()
            return [e.tagName, ...[r.x, r.y, r.width, r.height].map(Math.round)].join(' ')
          })
      )
    await Promise.all([
      journey('theme-form', async ({ p, click, d, input, get, check, save }) => {
        await click('Add entry')
        await input('Amount', '557')
        await click('Vegetables', d())
        await input('Note', 'Carrots')
        await d()
          .locator('.sheet-body')
          .evaluate((e) => {
            window.kept = [...e.querySelectorAll('input')]
          })
        await p.waitForTimeout(400)
        const state = () =>
          p.evaluate(() => [
            window.kept.map((e) => e.isConnected && e.value),
            window.kept.indexOf(document.activeElement),
            scrollY,
          ])
        const [before, boxes, first] = [await state(), await layout(p), await theme(p)]
        await toggle(p)
        await settled(p)
        assert.notEqual(await theme(p), first)
        assert.deepEqual(await state(), before)
        assert.deepEqual(await layout(p), boxes)
        await toggle(p, 5)
        await settled(p)
        assert.equal(await theme(p), first)
        assert.equal((await get('preferences')).theme, first)
        assert.deepEqual(await state(), before)
        assert.equal(await get(), null)
        await save('Save ₹557')
        await check('₹3,443')
      }),
      journey('theme-undo', async ({ p, click, save, check, get }) => {
        await click(/Home Wi-Fi/)
        await save(/Record ₹799/)
        await check('₹3,201')
        await toggle(p)
        await settled(p)
        await check('₹19,201')
        await click('Undo')
        await check('₹4,000')
        assert.equal((await get()).rows.filter((r) => r.bill).length, 0)
        await p.getByRole('button', { name: /Home Wi-Fi/ }).first().waitFor()
      }),
      journey(
        'theme-layout',
        async ({ p, nav }) => {
          for (const name of ['Home', 'Activity', 'Plan', 'Reports']) {
            await nav(name)
            await p.waitForTimeout(400)
            const boxes = await layout(p)
            await toggle(p)
            await settled(p)
            assert.deepEqual(await layout(p), boxes, name)
          }
        },
        1440
      ),
      journey('theme-first-paint', async ({ p }) => {
        for (const name of ['dark', 'light']) {
          if ((await theme(p)) !== name) await toggle(p)
          await settled(p)
          // Hold the app bundle back: the saved canvas must already be there without it.
          const bundle = /\/(?:src\/main\.jsx|assets\/index-[^/]+\.js)(?:\?.*)?$/
          let release
          const held = new Promise((done) => (release = done))
          const requested = p.waitForRequest(bundle)
          await p.route(bundle, async (route) => {
            await held
            await route.continue()
          })
          let early
          try {
            // Wait for the new document and its script request, not the blocked load event.
            await p.reload({ waitUntil: 'commit' })
            await requested
            await p.waitForFunction(() => document.body && !document.querySelector('main'))
            early = await p.evaluate(() => [
              document.documentElement.dataset.theme,
              getComputedStyle(document.documentElement).backgroundColor,
              document.querySelector('meta[name="theme-color"]').content,
            ])
          } finally {
            release()
          }
          await p.waitForLoadState('load')
          await p.unroute(bundle)
          await p.locator('main').waitFor()
          const expected =
            name === 'dark' ? ['dark', 'rgb(3, 3, 3)', '#030303'] : ['light', 'rgb(255, 255, 255)', '#ffffff']
          assert.deepEqual(early, expected)
        }
      }),
      journey('theme-privacy', async ({ p, click }) => {
        // Hiding amounts must drop a running crossfade, which holds a picture of the old figures.
        await toggle(p)
        await click('Hide amounts')
        await settled(p)
        assert.doesNotMatch(await p.locator('main').ariaSnapshot(), /₹[\d,]/)
        await toggle(p)
        await settled(p)
        assert.doesNotMatch(await p.locator('main').ariaSnapshot(), /₹[\d,]/)
      }),
    ])
  } finally {
    await b.close()
  }
}
main().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
