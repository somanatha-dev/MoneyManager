// Run against the local Vite server in fresh browser contexts. Playwright is test-only.
import { createRequire } from 'node:module'
import process from 'node:process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const require = createRequire(import.meta.url)
// MONEY_URL points the checks at another server.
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
      p.setDefaultTimeout(30000)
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
      await p.route('**/*', (r) => (r.request().url().startsWith(url) ? r.continue() : r.abort()))
      await p.goto(url)
      await p.locator('main').waitFor()
      await p.evaluate(() => document.fonts.ready)
      // Disposable sentinel records in both storage slots, including on reload.
      await p.evaluate(async () => {
        const { sample, fresh } = await import('/src/domain/model.js')
        localStorage.setItem('moneymanager:salary:1:demo', JSON.stringify(sample()))
        localStorage.setItem('moneymanager:salary:1:personal', JSON.stringify(fresh('2026-12-27')))
      })
      return { p, click, btn, nav, d, esc, shot, errors }
    }
    async function preview(w = 390, h = 844, dark = false) {
      const ctx = await setup(w, h),
        { p, click, btn } = ctx
      if (dark) {
        await p.keyboard.press('Alt+t')
        await p.locator('html[data-theme=dark]').waitFor()
        await p.waitForTimeout(350)
      }
      await click('Keep exploring')
      await click(/Demo workspace/)
      await click(/AI preview/)
      await p.locator('.ai-band').waitFor()
      const ask = async (text) => {
        await p.locator('.ai-composer textarea').fill(text)
        await click('Send')
        await btn('Stop').waitFor({ state: 'hidden' })
        await p.waitForTimeout(240)
      }
      return { ...ctx, ask }
    }
    async function check(part) {
      const { p, click, btn, nav, d, esc, shot, ask, errors } = await preview(
        part === 'context' ? 1440 : 390,
        part === 'context' ? 900 : 844,
        part === 'context'
      )
      p.setDefaultTimeout(13500)
      const storage = () => p.evaluate(() => JSON.stringify([localStorage, sessionStorage]))
      const all = () => p.locator('body').innerText()
      const body = async (pattern) => {
        await p.waitForTimeout(160)
        assert.match(await all(), pattern)
      }
      const amount = (name, val, root = d()) => root.getByLabel(name, { exact: true }).fill(val)
      const response = () => p.locator('.ai-turn').last().innerText()
      const closeAll = async () => {
        await p.locator('dialog[open]').last().waitFor({ state: 'hidden' })
        await p.waitForTimeout(270)
      }
      const settings = async () => click(/AI preview.*settings/)
      const old = await storage()
      const requests = []
      // All external traffic is blocked, including host browser extensions.
      // Assert successful requests and all app-initiated attempts, even blocked ones.
      p.on('requestfinished', (r) => {
        if (!r.url().startsWith(url) || r.method() !== 'GET') requests.push(new URL(r.url()).hostname)
      })
      const cdp = await p.context().newCDPSession(p)
      await cdp.send('Network.enable')
      cdp.on('Network.requestWillBeSent', ({ initiator, request }) => {
        const local = initiator.stack?.callFrames.some((f) => f.url.startsWith(url))
        if (local && (!request.url.startsWith(url) || request.method !== 'GET'))
          requests.push(new URL(request.url).hostname)
      })
      try {
        if (part === 'chat') {
          await click('Ask Your Finances')
          const input = p.locator('.ai-composer textarea')
          await input.fill('How much did I spend on food this month?')
          await input.press('Shift+Enter')
          assert.match(await input.inputValue(), /\n/)
          await input.press('Enter')
          await p.waitForTimeout(1350)
          assert.match(await response(), /8,800/)
          await ask('What about last month?')
          assert.match(await response(), /8,500/)
          await ask('Only restaurants.')
          assert.match(await response(), /5,300/)
          await p.locator('.ai-turn').last().locator('.ai-metric').click()
          await body(/Cafes/)
          await esc()
          await input.fill('draft one')
          await click('New chat')
          await input.fill('Why did I spend more this month?')
          await click('Send')
          await click('New chat')
          await p.waitForTimeout(1200)
          assert.equal(await p.locator('.ai-turn').count(), 0)
          await click('History')
          await click(/How much did I spend/, d())
          await closeAll()
          assert.equal(await input.inputValue(), 'draft one')
          await input.fill('Which bills are due next week?')
          await click('Send')
          await click('Stop')
          await body(/Reply stopped/)
          await p.locator('.ai-turn').last().getByText('Retry', { exact: true }).click()
          await p.waitForTimeout(1400)
          assert.match(await response(), /799/)
          await p.locator('.ai-turn').last().locator('button.ai-metric').click()
          await body(/Record payment/)
          await esc()
          await ask('Simulate error')
          await body(/interrupted/)
          await p.locator('.ai-turn').last().getByText('Retry', { exact: true }).click()
          await p.waitForTimeout(1450)
          assert.match(await response(), /Recorded spending/)
          await ask('Can you send my friend money?')
          assert.match(await response(), /cannot access/)
          await click('History')
          await click(/Rename How much/)
          await amount('Conversation name', 'Food diary')
          await click('Save name')
          await amount('Search conversations', 'Food diary')
          await click(/Delete Food diary/)
          await click('Confirm delete')
          await body(/No conversations found/)
          await esc()
        }
        if (part === 'proposal') {
          await click('Ask Your Finances')
          await ask('I want ₹80,000 for a laptop and can save ₹5,000 monthly.')
          await click('Review savings goal')
          await body(/16 contributions/)
          await amount('Monthly saving', '8000')
          await body(/10 contributions/)
          await click('Cancel')
          await closeAll()
          await click('Review savings goal')
          await amount('Monthly saving', '8000')
          await btn('Confirm in preview').evaluate((b) => {
            b.click()
            b.click()
          })
          await closeAll()
          await body(/Confirmed in preview/)
          await nav('Plan')
          await body(/10 contributions/)
          await click(/Before payday/)
          await amount('Purchase price', '30000')
          await body(/Projected shortfall/)
          await click('Save scenario')
          await closeAll()
          await click(/Next month.s budget/)
          await amount('Proposed expense limit', '50000')
          await body(/Funding gap/)
          await click('Confirm in preview')
          await closeAll()
          await body(/50,000 limit/)
          await click(/Set up from a sentence/)
          await click(/I earn/)
          await click('Review')
          await body(/16,299/)
          await click('Confirm in preview')
          await closeAll()
          await nav('Home')
          await body(/20,000/)
          await settings()
          await click('Reset preview')
          await click('Confirm reset')
          await closeAll()
          await nav('Plan')
          assert.doesNotMatch(await all(), /contributions ·|10 contributions|January · salary/)
        }
        if (part === 'entry') {
          await click('Add entry')
          await amount('Amount', '120')
          await click('Lunch')
          await click('Save ₹120')
          await closeAll()
          await body(/3,880/)
          await click('Undo')
          await body(/4,000/)
          await click('Add entry')
          await amount('Amount', '1499')
          await amount('Note', 'whey protein')
          await click('Use Groceries')
          await click('Search or create')
          await click(/Health & Fitness/, d())
          await p.locator('.ai-suggestion').waitFor()
          await shot('correction')
          await click('Just this time')
          await esc()
          await click('Add entry')
          await amount('Amount', '1499')
          await amount('Note', 'whey protein')
          await click('Use Groceries')
          await click('Search or create')
          await click(/Health & Fitness/, d())
          await click(/Remember for whey/)
          await click('Save + next')
          await p.waitForTimeout(350)
          await amount('Note', 'chocolate whey protein')
          await btn('Use Health & Fitness').waitFor()
          await amount('Note', 'Amazon ₹1,499')
          await btn('Dining').click()
          await p.waitForTimeout(440)
          await body(/Amazon sells/)
          assert.equal(await btn('Dining').getAttribute('aria-pressed'), 'true')
          await amount('Note', 'whey protein')
          await p.waitForTimeout(420)
          assert.equal(await btn('Dining').getAttribute('aria-pressed'), 'true')
          await esc()
          await settings()
          await click('Remove')
          await body(/Correct a suggestion/)
          await esc()
        }
        if (part === 'batch') {
          await click('Add entry')
          await amount('Amount', '77')
          await click('Describe entries')
          await click(/₹850 groceries/)
          await click('Review')
          await body(/₹970/)
          await esc()
          await esc()
          assert.equal(await d().getByLabel('Amount', { exact: true }).inputValue(), '77')
          await click('Describe entries')
          await click(/₹850 groceries/)
          await click('Review')
          await d().getByLabel('Priority').nth(0).selectOption('0')
          await d().getByLabel('Priority').nth(1).selectOption('1')
          await btn('Confirm in preview', d()).evaluate((b) => {
            b.click()
            b.click()
          })
          await closeAll()
          await body(/3,030/)
          await body(/19,030/)
          await click('Undo')
          await body(/4,000/)
          await click('Add entry')
          await click('Describe entries')
          await click(/Paid ₹9,500/)
          await click('Review')
          await d().getByLabel('Priority').nth(0).selectOption('0')
          await d().getByLabel('Priority').nth(1).selectOption('1')
          await click('Confirm in preview', d())
          await closeAll()
          await body(/9,701/)
          await click('All bills')
          await click('Paid')
          await body(/Home Wi-Fi/)
          await p.reload()
          await p.locator('.ai-band').waitFor()
          await nav('Home')
          await body(/4,000/)
        }
        if (part === 'bills') {
          await click('All bills')
          await click(/Review repeat/)
          await body(/3 entries/)
          await click('Not recurring')
          await closeAll()
          assert.doesNotMatch(await all(), /Review repeat/)
          await settings()
          await d().getByLabel('Sample scenario').selectOption({ label: 'No schedules' })
          await click('Reset preview')
          await click('Confirm reset')
          await closeAll()
          await click('Add bill')
          await click('Describe bills')
          await click(/Wi-Fi ₹799 every/)
          await click('Review')
          await click('Confirm in preview')
          await body(/Enter a first due date/)
          await d().getByLabel('First due date').nth(1).fill('2027-01-05')
          await d().getByLabel('First due date').nth(2).fill('2027-01-14')
          await body(/5 Mar 2027/)
          await body(/14 Jul 2027/)
          await d().getByText('Edit schedule').nth(1).click()
          await click('Use these details')
          await p.waitForTimeout(390)
          await click('Confirm in preview')
          await closeAll()
          await body(/4,000/)
          await click('All bills')
          await click(/Electricity.*5 Jan/)
          await click('Record payment', d())
          await amount('Amount paid', '1346')
          await click('Record ₹1,346')
          await closeAll()
          await nav('Home')
          await body(/2,654/)
          await body(/18,654/)
        }
        if (part === 'context') {
          await nav('Reports')
          await p.locator('.bar-chart button').nth(4).click()
          await click('Explain this trend')
          await ask('Explain this selection')
          assert.match(await response(), /1,340/)
          await click('Back to source')
          await p.waitForTimeout(330)
          assert.match(await p.locator('.chosen-day').innerText(), /1,340/)
          assert.equal(await p.evaluate(() => document.activeElement.innerText), 'Explain this trend')
          await nav('Activity')
          await p.getByLabel('Search transactions').fill('ice cream')
          await click('Ask about selection')
          await ask('Explain this selection')
          assert.match(await response(), /150/)
          await p.goBack()
          await p.waitForTimeout(280)
          assert.equal(await p.getByLabel('Search transactions').inputValue(), 'ice cream')
        }
        if (part === 'privacy') {
          await click('Ask Your Finances')
          await p.locator('textarea').fill('Private 55432 test')
          await click('Send')
          await click('Hide amounts')
          await p.waitForTimeout(1350)
          assert.doesNotMatch(await p.locator('body').ariaSnapshot(), /₹|55432/)
          assert.equal(await p.locator('.ai-turn').count(), 0)
          await click('Show amounts')
          await body(/Reply stopped/)
          await ask('I want a laptop and can save ₹500 monthly')
          await click('Review savings goal')
          await p.keyboard.press('Alt+h')
          await p.waitForTimeout(120)
          assert.doesNotMatch(await p.locator('body').ariaSnapshot(), /₹|laptop|55432/)
          await click('Show amounts')
          await settings()
          await d().getByLabel('Assistance', { exact: true }).click()
          await closeAll()
          await click('Add entry')
          assert.doesNotMatch(await d().innerText(), /Describe entries/)
          await esc()
          await click('Enable assistance')
          await click('Exit')
          await p.locator('.ai-band').waitFor({ state: 'hidden' })
        }

        if (part === 'isolation') {
          await p.goto(url + '#Preview/Ask')
          await p.reload()
          await p.locator('.ai-composer').waitFor()
          await p.emulateMedia({ reducedMotion: 'reduce' })
          const area = p.locator('.ai-messages')
          for (let i = 0; i < 4; i++) await ask('Why did I spend more this month?')
          const input = p.locator('.ai-composer textarea')
          await input.fill('Which bills are due next week?')
          await input.press('Enter')
          await area.evaluate((el) => {
            el.scrollTop = 32
          })
          await btn('Latest reply ↓').waitFor()
          await p.waitForTimeout(960)
          assert.ok(await area.evaluate((el) => el.scrollTop < 80))
          await click('Latest reply ↓')
          assert.ok(await area.evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight < 2))
          await click('Hide amounts')
          assert.equal(await btn('Copy').count(), 0)
          await click('Show amounts')
          await nav('Home')
          await click('All bills')
          await click(/Review repeat/)
          await click('Review schedule')
          await click('Confirm in preview')
          await closeAll()
          assert.doesNotMatch(await all(), /Review repeat/)
          await nav('Home')
          await body(/4,000/)
          await click('Exit')
          await p.locator('.ai-band').waitFor({ state: 'hidden' })
          await p.reload()
          await btn(/Demo workspace/).waitFor()
          assert.equal(await storage(), old)
          await p.context().addInitScript(() => {
            Object.defineProperty(window, 'localStorage', {
              get() {
                throw new Error('Blocked for test')
              },
            })
          })
          await p.goto(url + '#Preview/Ask')
          await p.reload()
          await ask('Why does the chart show less?')
          assert.match(await response(), /8,000/)
          await p.goto(url + '#Preview/Home')
          await p.reload()
          await p.locator('.ai-band').waitFor()
          assert.deepEqual(errors, [])
          assert.deepEqual(requests, [])
          console.log('PASS', part)
          return
        }
        if (part === 'observation') {
          const source = btn(/See why/)
          await source.scrollIntoViewIfNeeded()
          await source.click()
          await click('Ask about this')
          await ask('Explain this selection')
          assert.match(await response(), /1–27 November/)
          assert.match(await response(), /1,600/)
          await click('Back to source')
          await p.locator('.ai-chat').waitFor({ state: 'hidden' })
          await p.waitForTimeout(300)
          assert.ok(await source.evaluate((el) => document.activeElement === el))
          await click('Dismiss suggestion')
          await click(/Suggestion dismissed/)
          await source.waitFor()
          await click('Ask Your Finances')
          await click('New chat')
          await ask('How do I create a recurring bill?')
          await click('Add bill')
          await body(/Describe bills/)
          await esc()
        }
        if (part === 'samples') {
          await click('Add entry')
          await click('Describe entries')
          await d().locator('summary').click()
          await click('Voice transcript')
          assert.match(await d().locator('textarea').inputValue(), /breakfast/)
          await click('Market receipt')
          await amount('Rice', '209.50')
          await body(/409\.50/)
          await esc()
          await click('Statement')
          await d().getByText('Remove', { exact: true }).first().click()
          await body(/₹220/)
          await body(/₹900/)
          await esc()
          await d().locator('textarea').fill('Paid ₹799 for Wi-Fi')
          await click('Review')
          await d()
            .getByLabel(/Match ·/)
            .selectOption('separate')
          await d().getByLabel('Category').selectOption({ label: 'Dining' })
          await d().getByLabel('Priority').selectOption('1')
          await click('Confirm in preview')
          await closeAll()
          await body(/3,201/)
          await click('Add entry')
          await click('Describe entries')
          await d().locator('textarea').fill('Paid ₹799 for Wi-Fi')
          await click('Review')
          await d()
            .getByLabel(/Matching expense/)
            .selectOption({ index: 1 })
          await click('Confirm in preview')
          await closeAll()
          await body(/3,201/)
          await click('All bills')
          await click('Paid')
          await body(/Home Wi-Fi/)
        }

        assert.equal(await storage(), old)
        assert.deepEqual(requests, [])
        assert.deepEqual(errors, [])
        console.log('PASS', part)
      } catch (e) {
        console.log('FAIL', part, e.message.slice(0, 300))
        await shot('fail-' + part)
        process.exitCode = 1
      } finally {
        await p.context().close()
      }
    }
    for (const part of [
      'chat',
      'proposal',
      'entry',
      'batch',
      'bills',
      'context',
      'privacy',
      'isolation',
      'samples',
      'observation',
    ])
      await check(part)
  } finally {
    await b.close()
  }
}
main().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
