// The assistant preview. It works on sample data only, so every journey also checks that nothing
// saved in the browser changes and that nothing is sent.
import assert from 'node:assert/strict'
import { demo, desktop, run } from './harness.mjs'

const storage = (p) => p.evaluate(() => JSON.stringify([{ ...localStorage }]))
const own = { demo: demo(), personal: { ...demo(), opening: 4242 } }

const journey = (screen, run, options = {}) => ({
  hash: '#Preview/' + screen,
  store: own,
  ...options,
  async run(page) {
    const { p } = page
    await p.locator('.ai-bar').waitFor()
    const before = await storage(p)
    const composer = p.getByLabel('Ask a question')
    const ask = async (text) => {
      await composer.fill(text)
      await composer.press('Enter')
      await p.getByRole('button', { name: 'Send' }).waitFor({ state: 'visible' })
      return p.locator('.ai-turn').last().innerText()
    }
    const settle = () => p.waitForTimeout(80)
    await run({ ...page, composer, ask, settle, turn: p.locator('.ai-turn').last() })
    assert.equal(await storage(p), before, 'saved data')
  },
})

run({
  chat: journey('Ask', async ({ p, click, tap, fill, see, escape, closed, ask, turn, composer }) => {
    await composer.fill('two')
    await composer.press('Shift+Enter')
    assert.match(await composer.inputValue(), /\n/)
    assert.match(await ask('How much did I spend on food this month?'), /8,800/)
    assert.match(await ask('What about last month?'), /8,500/)
    assert.match(await ask('Only restaurants.'), /5,300/)
    await turn.locator('.pair').first().click()
    await see('entries, ₹')
    await escape()
    await closed()
    await composer.fill('a draft')
    await click('New chat')
    assert.equal(await p.locator('.ai-turn').count(), 0)
    await click('History')
    await tap(/^How much did I spend/)
    await closed()
    assert.equal(await composer.inputValue(), 'a draft')
    assert.match(await ask('Can you send my friend money?'), /cannot access/)
    await ask('Simulate error')
    await see('interrupted')
    await turn.getByText('Retry', { exact: true }).click()
    await turn.getByText('Recorded spending').first().waitFor()
    await click('History')
    await tap(/^Rename How much/)
    await fill('Conversation name', 'Food diary')
    await tap('Save name')
    await fill('Search conversations', 'Food diary')
    await tap(/^Delete Food diary/)
    await tap('Confirm delete')
    await see('No conversations found')
  }),

  'stop-and-retry': journey('Ask', async ({ p, click, see, turn, composer }) => {
    await composer.fill('Which bills are due next week?')
    // Hold the sample reply back, so a busy computer still has time to press Stop.
    await p.evaluate(() => {
      const timer = window.setTimeout
      window.setTimeout = (task, ms, ...rest) => timer(task, ms + 20_000, ...rest)
      window.restoreTimer = () => (window.setTimeout = timer)
    })
    await click('Send')
    await click('Stop')
    await p.evaluate(() => void window.restoreTimer())
    await see('Reply stopped')
    await turn.getByText('Retry', { exact: true }).click()
    await turn.getByText('₹799').first().waitFor()
    await click(/^Home Wi-Fi/, turn)
    await see('Still to pay')
  }),

  'ask-from-home': {
    size: desktop,
    async run({ p, click }) {
      await click('Which bills are due next week?')
      await p.locator('.ai-turn').getByText('₹799').first().waitFor()
      assert.match(p.url(), /#Preview\/Ask$/)
      await click('Exit')
      await p.locator('.ai-bar').waitFor({ state: 'hidden' })
      await p.locator('.home-hero').waitFor()
    },
  },

  proposals: journey('Ask', async ({ p, click, tap, fill, see, closed, go, ask }) => {
    await ask('I want ₹80,000 for a laptop and can save ₹5,000 monthly.')
    await click('Review savings goal')
    await see('16 contributions')
    await fill('Monthly saving', '8000')
    await see('10 contributions')
    await p
      .locator('dialog[open]')
      .getByRole('button', { name: 'Confirm in preview' })
      .evaluate((button) => {
        button.click()
        button.click()
      })
    await closed()
    await see('Confirmed in preview')
    await go('Plan')
    assert.equal(await p.getByText('10 contributions').count(), 1)
    await click(/^Before payday/)
    await fill('Purchase price', '30000')
    await see('Projected shortfall')
    await tap('Save scenario')
    await closed()
    await click(/^Next month’s budget/)
    await fill('Proposed expense limit', '50000')
    await see('Funding gap')
    await tap('Confirm in preview')
    await closed()
    await see('₹50,000 limit')
    await click('AI preview settings')
    await tap('Reset preview')
    await tap('Confirm reset')
    await closed()
    await go('Plan')
    assert.equal(await p.getByText('10 contributions').count(), 0)
  }),

  suggestions: journey('Home', async ({ click, tap, fill, sheet, see, escape, closed }) => {
    const what = () => sheet().getByLabel('What was it for?')
    await click('Add an entry')
    await fill('Amount', '1499')
    await what().fill('gym')
    await sheet().getByText('Use it').first().or(sheet().getByText(/^Use Gym/)).first().click()
    await fill('Note', 'whey protein')
    await tap(/^Remember for whey/)
    await escape()
    await closed()
    await click('AI preview settings')
    await see('whey')
    await tap('Remove')
    await see('Correct a suggestion')
  }),

  describe: journey('Home', async ({ p, click, tap, fill, sheet, see, closed }) => {
    await click('Add an entry')
    await fill('Amount', '77')
    await tap('Describe entries')
    await tap(/^₹850 groceries/)
    await tap('Review')
    await see('₹970')
    const pick = (name, i, value) => sheet().getByLabel(name).nth(i).selectOption(value)
    await pick('Priority', 0, '0')
    await pick('Priority', 1, '1')
    await tap('Confirm in preview')
    await closed()
    await click('Undo')
    await click('Add an entry')
    await tap('Describe entries')
    await sheet().locator('textarea').fill('Paid ₹799 for Wi-Fi')
    await tap('Review')
    await sheet().getByLabel(/^Matches Home Wi-Fi/).selectOption('link')
    if (await sheet().getByLabel('Priority').count()) await pick('Priority', 0, '0')
    await tap('Confirm in preview')
    await closed()
    await click('All bills')
    await click('Paid')
    await p.locator('.bill-list').getByText('Home Wi-Fi').waitFor()
  }),

  schedules: journey('Bills', async ({ p, click, tap, sheet, see, closed, go }) => {
    await click('Review repeat')
    await see('3 entries')
    await tap('Not recurring')
    await closed()
    assert.equal(await p.getByText('Review repeat').count(), 0)
    await click('AI preview settings')
    await sheet().getByLabel('Sample scenario').selectOption('No schedules')
    await tap('Reset preview')
    await tap('Confirm reset')
    await closed()
    await go('Plan')
    await click('Add a bill')
    await tap('Describe bills')
    await tap(/Wi-Fi ₹799 every/)
    await tap('Review')
    await tap('Confirm in preview')
    await see('first due date')
    await sheet().getByLabel('First due date').nth(1).fill('2027-01-05')
    await sheet().getByLabel('First due date').nth(2).fill('2027-01-14')
    await see('5 Mar 2027')
    await tap('Edit schedule')
    await tap('Use these details')
    await p.waitForTimeout(200)
    await tap('Confirm in preview')
    await closed()
    await see('Electricity')
  }),

  'ask-about-a-selection': journey(
    'Activity',
    async ({ p, click, ask, escape }) => {
      await click('Filters')
      await p.getByLabel('Search entries').fill('ice cream')
      await click('Ask about these entries')
      assert.match(await ask('Explain this selection'), /150/)
      await escape()
      await p.locator('.activity-month').waitFor()
      assert.equal(await p.locator('.ai-chat').count(), 0)
    },
    { size: desktop }
  ),

  observation: journey('Home', async ({ p, click, tap, ask, see }) => {
    await click('See why')
    await tap('Ask about this')
    const reply = await ask('Explain this selection')
    assert.match(reply, /1–27 November/)
    assert.match(reply, /1,600/)
    await click('Back')
    await p.locator('.ai-chat').waitFor({ state: 'hidden' })
    await click('Dismiss suggestion')
    await click('Suggestion dismissed. Undo')
    await see('See why')
  }),

  hiding: journey('Ask', async ({ p, click, ask, see, composer, sheet }) => {
    await ask('Private 55432 test')
    await click('Hide ₹')
    await see('Preview hidden')
    assert.doesNotMatch(await p.locator('body').ariaSnapshot(), /₹|55432/)
    await click('Show amounts')
    await ask('I want a laptop and can save ₹500 monthly')
    await click('Review savings goal')
    await sheet().waitFor()
    await p.keyboard.press('Alt+h')
    await see('Preview hidden')
    assert.doesNotMatch(await p.locator('body').ariaSnapshot(), /₹|laptop|55432/)
    await click('Show amounts')
    await composer.waitFor()
    await click('AI preview settings')
    await sheet().getByRole('switch', { name: 'Assistance' }).click()
    await sheet().waitFor({ state: 'hidden' })
    await click('Add an entry')
    assert.equal(await sheet().getByText('Describe entries').count(), 0)
    await p.keyboard.press('Escape')
    await sheet().waitFor({ state: 'hidden' })
    await click('Turn assistance on')
  }),

  'long-chat': journey('Ask', async ({ p, click, ask, composer }) => {
    const area = p.locator('.ai-messages')
    for (let i = 0; i < 3; i++) await ask('Why did I spend more this month?')
    await composer.fill('Which bills are due next week?')
    await composer.press('Enter')
    await area.evaluate((element) => (element.scrollTop = 20))
    await click('Latest reply')
    await p.waitForTimeout(60)
    assert.ok(await area.evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight < 60))
  }),

  'without-storage': {
    hash: '#Preview/Ask',
    async run({ p, context }) {
      await context.addInitScript(() => {
        Object.defineProperty(window, 'localStorage', {
          get() {
            throw new Error('Blocked for this check')
          },
        })
      })
      await p.reload()
      const composer = p.getByLabel('Ask a question')
      await composer.fill('Why does the chart show less?')
      await composer.press('Enter')
      await p.locator('.ai-turn').getByText('₹8,000').first().waitFor()
    },
  },
})
