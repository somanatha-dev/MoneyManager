// The assistant of the connected website, from the first question to deleting the chat. Groq is only pretended.
import assert from 'node:assert/strict'
import { sum } from '../../../Frontend/src/domain/model.js'
import { demoBills, sample } from '../../../Frontend/tests/fixtures/ledger.js'
import { openStage, report } from './stage.mjs'
import { reply } from '../../src/ai/fake.js'

let waiting = false
/** What was sent along of earlier questions. */
let remembered = []
/** Groq says that nothing is left. */
let limit
const nothing = {
  ...{ topic: 'open', period: 'none', category: 'none', priority: 'none' },
  ...{ calculations: [], sentences: [], follow: [] },
}
const answers = {
  explain: ({ facts }) => ({
    sentences: [
      {
        text: `Fruit stands out, it rose by {${facts?.find(({ about }) => about === 'Fruit')?.id}}.`,
        certain: true,
      },
    ],
  }),
  // Words that mean nothing to the app are read by AI. Open questions are also answered by it.
  chat({ question, earlier = [] }) {
    remembered = earlier
    if (limit) return limit.clone()
    if (waiting) return 'wait'
    return /zork/.test(question)
      ? { ...nothing, topic: 'spending', period: 'this month', category: 'Dining' }
      : {
          ...nothing,
          calculations: [
            { id: 'calc1', about: 'saved with eight fewer visits', op: 'multiply', a: 'c2Each', b: '8' },
          ],
          sentences: [{ text: 'With eight fewer visits you could keep about {calc1}.', certain: true }],
        }
  },
  insights: () => ({
    calculations: [],
    items: [{ kind: 'good', text: 'You spent {spent} so far.', certain: true }],
  }),
  // The category and the icon are asked for at the same time, and the icon with a capital letter. Either can be first.
  name: ({ words }) =>
    /whey/i.test(words) ? { category: 'Health & Fitness', icon: 'cup' } : { category: 'unsure', icon: 'paw' },
}
const stage = await openStage({ answers, questionsPerMinute: 1000 })
const { origin, email, boss, errors, page, tools, groq, close } = stage
const p = await page()
const { d, click, tap, fill, closed, see, snapshot, visit, login } = tools(p)
const calls = () => groq.calls.length
const turns = () => p.locator('.ai-turn')
const last = () => turns().last()
const field = () => p.getByLabel('Ask a question')
async function ask(question) {
  const before = await turns().count()
  await field().fill(question)
  await field().press('Enter')
  await turns().nth(before).waitFor()
  await p.getByRole('button', { name: 'Stop', exact: true }).waitFor({ state: 'detached' })
  return last().innerText()
}
/** What the app holds and what is stored, and nothing in between. */
const settled = () => p.waitForLoadState('networkidle')
const book = { ...sample(), bills: demoBills() }
book.start = '2026-10-01'
book.cats.push({ id: 'fit', name: 'Health & Fitness', level: 0, icon: 'heart', tint: 'violet' })
for (const month of ['10', '11', '12'])
  book.rows.push({
    ...{ id: 'yoga' + month, type: 'expense', date: `2026-${month}-18`, time: '09:00', amount: 180000 },
    ...{ note: 'Yoga studio', cat: 'fit', level: 0, fixed: false },
  })
// The nightly review has its own checks, and would open over these.
book.enabled = false
book.reviewed = Object.fromEntries(
  Array.from({ length: 27 }, (_, i) => ['2026-12-' + String(i + 1).padStart(2, '0'), true])
)

try {
  await login(email)
  await fill('Monthly salary', '50000')
  await fill('Monthly spending limit', '25000')
  await tap('Start')
  await closed()
  await visit('Profile')
  await click(/^Backup/)
  await d()
    .locator('input[type=file]')
    .setInputFiles({
      name: 'fixture.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(book)),
    })
  await tap('Replace')
  await closed()

  await visit('Home')
  await click('Open chat')
  await see('What would you like to know?')
  const spent = (rows, cats, month) =>
    sum(rows.filter((r) => r.type === 'expense' && cats.includes(r.cat) && r.date.startsWith(month)))
  const rupees = (value) => '₹' + (value / 100).toLocaleString('en-IN')
  const foods = ['food', 'fruit', 'veg']
  assert.ok(
    (await ask('How much did I spend on food this month?')).includes(
      rupees(spent(book.rows, foods, '2026-12'))
    )
  )
  assert.ok((await ask('What about last month?')).includes(rupees(spent(book.rows, foods, '2026-11'))))
  const narrowed = rupees(spent(book.rows, ['food'], '2026-11'))
  assert.ok((await ask('Only restaurants.')).includes(narrowed))
  await p.waitForURL(/#Ask\/[0-9a-f]{24}$/)
  const address = p.url()
  await p.reload()
  await turns().nth(2).waitFor()
  assert.equal(await turns().count(), 3)
  assert.ok((await last().innerText()).includes(narrowed))
  assert.ok((await ask('And this month?')).includes(rupees(spent(book.rows, ['food'], '2026-12'))))
  assert.equal(calls(), 0)
  console.log('PASS follow-up questions keep their subject, also after a reload, without AI')

  await last().locator('.ai-evidence').click()
  const listed = await rowsInSheet()
  assert.equal(
    listed,
    book.rows.filter((r) => r.type === 'expense' && r.cat === 'food' && r.date > '2026-12').length
  )
  await tap('Open in Activity')
  await p.locator('.app[data-page="Activity"]').waitFor()
  await see('Dining in')
  await p.goBack()
  await turns().nth(3).waitFor()
  await ask('Show dining expenses over ₹500.')
  await last().locator('.ai-evidence').click()
  const over = book.rows.filter(
    (r) => r.type === 'expense' && r.cat === 'food' && r.amount > 50000 && r.date > '2026-12'
  )
  assert.equal(await rowsInSheet(), over.length)
  await tap('Open in Activity')
  await p.getByRole('button', { name: 'Remove Over ₹500' }).click()
  await p.getByRole('button', { name: 'Remove Over ₹500' }).waitFor({ state: 'detached' })
  console.log('PASS the entries behind an answer open in Activity, and its filters come off')

  await visit('Profile')
  await click(/^Assistant/)
  await d().getByRole('switch', { name: 'Use AI' }).click()
  await see('Before you switch this on')
  assert.equal(calls(), 0)
  await tap('Switch on')
  await d().getByRole('switch', { name: 'Suggest by itself' }).waitFor()
  await tap('Close')
  await closed()
  await visit('Home')
  await see('Ask AI about your money')
  // Nobody has to ask for insights.
  await see('AI noticed')
  await see('You spent ₹')
  assert.equal(calls(), 1)
  await click('Open chat')
  await ask('Why did I spend more this month?')
  await see('Explained with AI')
  assert.equal(calls(), 2)
  await p.reload()
  await see('Explained with AI')
  for (const name of ['Home', 'Activity', 'Plan', 'Reports']) await visit(name)
  await see('Written by AI')
  await see('You spent ₹')
  await settled()
  assert.equal(calls(), 2)
  console.log('PASS after consent AI notices things by itself, once for Home and Reports together')

  await visit('Home')
  await click('Open chat')
  waiting = true
  await field().fill('gimme the zork of my plonk')
  await field().press('Enter')
  await p.waitForFunction(() => document.querySelector('.ai-turn'))
  await click('Stop')
  await see('Reply stopped')
  waiting = false
  assert.equal(await turns().count(), 1)
  await click('Retry')
  await last().locator('.ai-answer').waitFor()
  assert.equal(await turns().count(), 1)
  await p.reload()
  await turns().first().waitFor()
  assert.equal(await turns().count(), 1)
  console.log('PASS a stopped reply can be asked again, in the same place')

  const meals = book.rows.filter((r) => r.type === 'expense' && r.cat === 'food' && r.date > '2026-12')
  const eight = Math.round(sum(meals) / meals.length / 100) * 8 * 100
  const open = await ask('How can I spend less on eating out?')
  assert.ok(open.startsWith('How can I spend less on eating out?') || open.includes('Answered with AI'), open)
  assert.ok(open.includes(`keep about ${rupees(eight)}`), open)
  assert.ok(open.includes('× 8'), open)
  await p.reload()
  await see('Answered with AI')
  await ask('And how can I save the most?')
  // Today's earlier questions go along, with their answers, but at most five of them.
  assert.ok(remembered.length > 1 && remembered.length <= 5, String(remembered.length))
  assert.equal(remembered.at(-1).question, 'How can I spend less on eating out?')
  assert.ok(remembered.at(-1).answer.includes(rupees(eight)), remembered.at(-1).answer)
  let asked = calls()
  const local = await ask('How much did I spend this month?')
  assert.ok(!local.includes('Answered with AI'), local)
  assert.equal(calls(), asked)
  await inAnswer('Ask AI instead')
  await last().getByText('Answered with AI').waitFor()
  assert.equal(calls(), asked + 1)
  console.log('PASS an open question is answered by AI, and so is any other when it is asked for')

  asked = calls()
  await visit('Home')
  await visit('Reports')
  await see('Written by AI')
  await p.reload()
  await see('Written by AI')
  await settled()
  assert.equal(calls(), asked)
  await click('Add an entry')
  await fill('Amount', '450')
  await fill('What was it for?', 'Bruno')
  assert.equal(calls(), asked)
  // It comes by itself after a short pause.
  await see('Icon picked by AI')
  assert.equal(calls(), asked + 1)
  await tap('Use Bruno')
  await tap('Save')
  await closed()
  assert.equal((await snapshot()).cats.at(-1).icon, 'paw')
  // Insights stay on the screen, and say that they are older than the entry. They are not asked for each time.
  await see('Your entries changed after this')
  await see('You spent ₹')
  await settled()
  assert.equal(calls(), asked + 1)
  await click('Look again')
  await see('Written by AI')
  assert.equal(calls(), asked + 2)
  await click('Undo')
  await see('Change undone.')
  console.log('PASS insights are kept once they were found, and AI picks an icon by itself that is saved')

  await visit('Home')
  await click('Open chat')
  const count = (await snapshot()).rows.length
  await ask('₹850 groceries yesterday and ₹120 auto today')
  assert.equal((await snapshot()).rows.length, count)
  await inAnswer('Review entries')
  await see('₹970')
  await d().getByLabel('Category', { exact: true }).first().selectOption({ label: 'Vegetables' })
  await d().getByLabel('How necessary', { exact: true }).first().selectOption({ label: 'Necessary' })
  await d()
    .getByRole('button', { name: 'Save 2 entries' })
    .evaluate((button) => {
      button.click()
      button.click()
    })
  await closed()
  const added = (await snapshot()).rows.slice(count)
  assert.deepEqual(
    added.map((r) => [r.amount, r.date]),
    [
      [85000, '2026-12-26'],
      [12000, '2026-12-27'],
    ]
  )
  await last().getByText('Saved', { exact: true }).waitFor()
  await click('Undo')
  await see('Change undone.')
  assert.equal((await snapshot()).rows.length, count)
  await last().getByRole('button', { name: 'Review entries' }).waitFor()
  console.log('PASS a sentence becomes entries once, after they were checked, and Undo takes both back')

  await ask('Save ₹80,000 for a laptop at ₹5,000 monthly.')
  await inAnswer('Review savings goal')
  await see('16 contributions')
  assert.equal((await snapshot()).goals.length, 0)
  await tap('Save goal')
  await closed()
  await visit('Plan')
  await click(/^Laptop/)
  await tap('Put aside')
  await closed()
  const [goal] = (await snapshot()).goals
  assert.deepEqual([goal.target, goal.monthly, goal.saved], [8000000, 500000, 500000])
  await click(/^Before payday/)
  await fill('Purchase price', '30000')
  await see('You would be short')
  await tap('Close')
  await closed()
  console.log('PASS a goal is made, filled and counted before payday')

  await visit('Home')
  await click('Open chat')
  await ask('How much did I spend this month?')
  await click('Add an entry')
  await fill('Amount', '1499')
  await fill('What was it for?', 'whey protein')
  asked = calls()
  await d()
    .getByRole('button', { name: /^Health & Fitness Suggested by AI/ })
    .click()
  assert.equal(calls(), asked + 1)
  await tap('Remember “whey protein” as Health & Fitness')
  await d()
    .getByRole('button', { name: /^Remember/ })
    .waitFor({ state: 'detached' })
  await tap('Save')
  await closed()
  assert.equal((await snapshot()).rows.at(-1).note, 'whey protein')
  await see('Your entries changed after this answer')
  await click('Refresh')
  await p.waitForFunction(() => document.querySelectorAll('.ai-turn').length === 2)
  await visit('Home')
  await click('Add an entry')
  await fill('What was it for?', 'whey protein 1kg')
  await d()
    .getByRole('button', { name: /Remembered for/ })
    .waitFor()
  assert.equal(calls(), asked + 1)
  await p.keyboard.press('Escape')
  await p.keyboard.press('Escape')
  await closed()
  await visit('Profile')
  await click(/^Assistant/)
  await tap('Forget whey protein')
  await see('then tap “Remember” to see it here')
  assert.deepEqual((await snapshot()).hints, [])
  console.log('PASS a category is asked for once, remembered and forgotten, and old answers say so')

  await visit('Bills')
  await click('Review repeat')
  await tap('Schedule it')
  await tap('Schedule bill')
  await closed()
  assert.deepEqual(
    (({ name, start, interval }) => [name, start, interval])((await snapshot()).bills.at(-1)),
    ['Yoga studio', '2027-01-18', 1]
  )
  await click('Undo')
  await see('Change undone.')
  await click('Review repeat')
  await tap('Not a bill')
  await closed()
  await visit('Bills')
  await settled()
  assert.equal(await p.getByRole('button', { name: 'Review repeat' }).count(), 0)
  await click('Describe bills')
  await fill('Description', 'Maid ₹2,500 monthly on the 5th, gym ₹1,500 every three months on the 10th')
  await tap('Review')
  await tap('Schedule 2 bills')
  await closed()
  assert.deepEqual(
    (await snapshot()).bills.slice(-2).map((b) => [b.amount, b.interval, b.start]),
    [
      [250000, 1, '2027-01-05'],
      [150000, 3, '2027-01-10'],
    ]
  )
  console.log('PASS repeats and described bills are scheduled only after they were checked')

  await visit('Activity')
  await click('Search')
  await d().locator('input').first().fill('dining over 300 last month')
  await tap(/^November, Dining, Over ₹300/)
  await see('Dining in')
  await click('Ask about these entries')
  await see('What would you like to understand?')
  await click('Explain this selection')
  await last().locator('.ai-answer').waitFor()
  await p.getByRole('button', { name: 'Stop', exact: true }).waitFor({ state: 'detached' })
  assert.match(await last().innerText(), /3 expenses, ₹5,300/)
  await visit('Reports')
  await click('Monthly review')
  await see('Monthly review of December')
  await last().locator('.ai-answer').waitFor()
  await p.getByRole('button', { name: 'Stop', exact: true }).waitFor({ state: 'detached' })
  console.log('PASS search, selections and the monthly review')

  const opened = new URL(p.url()).hash.slice(1)
  await field().blur()
  await click('Hide amounts')
  await see('Your chat is covered')
  assert.ok(!/₹\d/.test(await p.locator('body').innerText()))
  await visit('Plan')
  await click(/^Laptop/)
  await tap('Show amounts')
  await d().getByLabel('Put aside').waitFor()
  await tap('Close')
  await closed()
  await visit(opened)
  await turns().first().waitFor()
  await click('History')
  const chats = await rowsInSheet()
  assert.ok(chats >= 4)
  await d().getByLabel('Search conversations').fill('restaurants')
  await p.waitForFunction(() => document.querySelectorAll('dialog[open] .row').length === 1)
  await tap(/^Rename/)
  await fill('Conversation name', 'Food questions')
  await tap('Save name')
  await see('Food questions')
  await tap(/^Delete Food questions/)
  await tap('Confirm delete')
  await p.waitForFunction(() => !document.body.innerText.includes('Food questions'))
  await tap('Close')
  await closed()
  await p.goto(address.replace('#', '?gone#'))
  await see('no longer')
  console.log('PASS hiding covers chats, and history can be searched, renamed and deleted')

  const chief = tools(await page())
  await chief.login(boss.email)
  await chief.visit('People')
  await chief.click('Create account')
  await chief.fill('Name', 'Ravi Test')
  await chief.fill('Email', 'ravi@example.test')
  await chief.tap('Create account')
  await chief.see('account is ready')
  const given = await chief.d().locator('.given dd').last().innerText()
  await visit('Home')
  await click('Open chat')
  await ask('How much did I spend this month?')
  await p.waitForURL(/#Ask\/[0-9a-f]{24}$/)
  const own = p.url().split('#')[1]
  const other = await page(true)
  const o = tools(other)
  await o.login('ravi@example.test', other, given)
  await o.fill('Monthly salary', '25000')
  await o.fill('Monthly spending limit', '10000')
  await o.tap('Start')
  await o.closed()
  await other.goto(origin + '/?other#' + own)
  await o.see('no longer')
  assert.equal(await other.locator('.ai-turn').count(), 0)
  await o.click('History')
  await o.see('Your chats will be listed here')
  await other.keyboard.press('Escape')
  await o.closed()
  await other.getByLabel('Ask a question').fill('How much did I spend this month?')
  await other.getByLabel('Ask a question').press('Enter')
  await other.locator('.ai-answer').waitFor()
  assert.match(await other.locator('.ai-answer').innerText(), /Nothing/)
  console.log('PASS another account sees nothing of it, on a phone')

  // A limit is an answer like any other, and says when to come back.
  limit = reply(429, {}, { 'retry-after': '1' })
  const full = await ask('How could I plan my evenings better?')
  assert.match(full, /limit for this minute is reached. Please try again in a minute/)
  // This journey asks as much in a minute as Groq allows, so the count starts again before the next limit.
  await stage.store.aibudget.deleteMany({})
  limit = reply(429, 'Rate limit reached on requests per day (RPD)')
  assert.match(
    await ask('How could I plan my mornings better?'),
    /Today’s AI limit is reached. Please try again tomorrow/
  )
  const still = await ask('How much did I spend on food this month?')
  assert.ok(still.includes('₹') && !still.includes('limit'), still)
  console.log('PASS a used up limit is answered in words, and the app still answers what it can')

  await click('History')
  await tap('Clear history')
  await tap(/^(Delete all|Confirm|Clear)/)
  await see('Your chats will be listed here')
  await tap('Close')
  await visit('Profile')
  await click(/^Assistant/)
  await d().getByRole('switch', { name: 'Assistant', exact: true }).click()
  await see('switched off')
  await tap('Close')
  await closed()
  await visit('Home')
  await settled()
  assert.equal(await p.getByRole('button', { name: 'Open chat' }).count(), 0)
  await p.goto(origin + '/?off#Ask')
  await see('The assistant is switched off')
  assert.deepEqual(errors, [])
  console.log('PASS chats are cleared and the assistant is switched off')
} catch (e) {
  console.error('Assistant failure', e.stack.slice(0, 700))
  report('Assistant', e.stack.slice(0, 700))
  console.error((await p.locator('body').innerText()).replace(/#.*/g, '').slice(-500))
  if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT })
  process.exitCode = 1
} finally {
  await close()
}

async function rowsInSheet() {
  await d().locator('.row').first().waitFor()
  return d().locator('.row').count()
}
/** A button in the newest answer. */
async function inAnswer(name) {
  await last().getByRole('button', { name, exact: true }).click()
}
