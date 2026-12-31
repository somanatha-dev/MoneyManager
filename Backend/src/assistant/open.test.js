// What the AI may say about someone's money, without a server. The sentences are the kind a model really writes.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { picture } = require('./picture')
const { understand } = require('./understand')
const { chatTask, insightTask, openAnswer, insightsFrom } = require('./open')
const { nameTask, pointsFrom } = require('./tasks')
const { withPlaces } = require('./ranks')
const { shapeOf, tokensIn } = require('../ai/groq')
const { free } = require('../ai/settings')
const { sum } = require('../../../Frontend/src/domain/model.js')
const { evidence, plain } = require('../../../Frontend/src/domain/evidence.js')
const { migrateLedger } = require('../../../Frontend/src/domain/storage.js')
const { demoBills, sample } = require('../../../Frontend/tests/fixtures/ledger.js')

const today = '2026-12-27'
const ledger = () => migrateLedger({ ...sample(), bills: demoBills() })
const look = (question = '', more = {}) =>
  picture({ db: ledger(), today, question, names: ['Asha', 'Aarav'], ...more })
const { facts } = look('Can I save 50,000 in 6 months?')
const say = (text, calculations = [], certain = true) =>
  openAnswer({ calculations, sentences: [{ text, certain }], follow: [] }, facts)

test('questions that rules cannot answer are never answered by one', () => {
  for (const question of [
    ...['How can I save more money?', 'where am i wasting money', 'Give me tips to reduce my dining cost'],
    ...['Is my spending healthy?', 'what are my bad habits', 'am i spending too much on food'],
    ...['What is an SIP?', 'explain compound interest', 'whats inflation', 'What does emergency fund mean?'],
    ...['If I stop eating out twice a week how much do I save?', 'how much could i save if i cook at home'],
    ...['When will I be debt free?', 'Predict my spending next month', 'how long till i can buy a bike'],
    ...['Why is my balance low?', 'Tell me something interesting about my money', 'is my rent too high'],
    ...['who won the match yesterday', 'write a poem about my money', 'any way to spend less on cabs?'],
    ...['What if I lose my job?', 'Make a weekly budget for groceries', 'am i doing okay with money'],
    ...['How can I spend less on eating out?', 'how do i stop buying so much'],
    ...['difference between necessary and moderate spending?', 'What should I do about my loan to Aarav?'],
  ]) {
    const { sure, beyond, topic } = understand(question, undefined, ledger(), today)
    assert.equal(sure, false, question)
    assert.ok(beyond || topic === 'unclear', `${question}: ${topic}`)
  }
})

test('plain questions are still answered without the AI', () => {
  for (const [question, topic] of [
    ['Why did my spending change?', 'compare'],
    ['How much did I earn this month?', 'income'],
    ['Where did most of my money go?', 'top'],
    ['What percentage of my salary goes to rent?', 'part'],
    ['Which day of the week do I spend the most?', 'days'],
    ['do i spend more on weekends', 'days'],
    ['which day is cheapest', 'days'],
    ['what share of my income goes to dining', 'part'],
    ['How many times did I take a cab?', 'times'],
    ['how often did I eat out last month', 'times'],
    ['How much did I spend on transport vs dining?', 'sides'],
    ['did i spend more on dining or transport', 'sides'],
    ['How much did I spend at Zara?', 'spending'],
    ['How are my goals doing?', 'goals'],
    ['What is my average daily spending?', 'average'],
    ['Make me a plan to save 50000 in 6 months', 'goal'],
    ['delete all my entries', 'help'],
    ['remind me to pay rent', 'help'],
    ['hello there', 'hello'],
  ]) {
    const found = understand(question, undefined, ledger(), today)
    assert.deepEqual([found.topic, found.sure], [topic, true], question)
  }
})

test('every figure that is sent is ours, and nothing personal is', () => {
  const db = ledger()
  const { facts, lines, times } = look('How much of my salary goes to dining?')
  for (const { name, amount, filter } of facts.filter((fact) => fact.filter))
    assert.equal(sum(evidence(db, filter)), amount, name)
  const value = (id) => facts.find((fact) => fact.id === id)
  assert.equal(value('c1').name, 'Dining, now', 'what was asked about comes first')
  assert.equal(value('c1Income').percent, 10)
  assert.equal(value('kept').amount, value('earned').amount - value('spent').amount)
  assert.equal(new Set(facts.map(({ id }) => id)).size, facts.length)
  assert.match(times.now, /^December, day 27, not over yet$/)
  const sent = lines.join('\n')
  for (const { note } of db.rows.filter((row) => row.note && !db.cats.some(({ name }) => name === row.note)))
    assert.ok(!sent.includes(note), note)
  // A goal or a category that carries a name stays here.
  const named = ledger()
  named.goals = [{ id: 'g', name: 'Gift for Aarav', target: 500000, monthly: 100000, saved: 0 }]
  named.cats.find(({ id }) => id === 'food').name = 'Asha treats'
  const other = picture({ db: named, today, question: '', names: ['Asha', 'Aarav'] })
  assert.doesNotMatch(other.lines.join('\n') + JSON.stringify(other.facts), /Aarav|Asha/)
})

test('numbers in a question can be counted with', () => {
  const months = [{ id: 'months', about: 'months of saving', op: 'parts_needed', a: 'q1', b: 'monthKept' }]
  const answer = say('At your usual pace that takes about {months} months.', months)
  assert.equal(plain(answer.text), 'At your usual pace that takes about 2 months.')
  assert.deepEqual([answer.metrics[0].shown, answer.metrics[0].value], ['2', null])
  assert.equal(plain(answer.metrics[0].how), '₹50,000 in parts of ₹30,200')
  const each = say('That is {each} a month.', [
    { id: 'each', about: 'each month', op: 'divide', a: '{q1}', b: 'q2' },
  ])
  assert.equal(plain(each.text), 'That is ₹8,333 a month.')
  const chain = [
    { id: 'fewerCabs', about: 'fewerCabs', op: 'multiply', a: 'c3Each', b: '4' },
    { id: 'part', about: 'share', op: 'percent_of', a: 'fewerCabs', b: 'earned' },
  ]
  assert.equal(
    plain(say('Together {fewerCabs}, or {part} of your income.', chain).text),
    'Together ₹1,868, or 4% of your income.'
  )
  assert.deepEqual(
    say('Together {fewerCabs}.', chain).metrics.map(({ name }) => name),
    ['Fewer cabs']
  )
  // A result never takes the place of a figure.
  const trick = [{ id: 'spent', about: 'one cab', op: 'multiply', a: 'c3Each', b: '1' }]
  assert.equal(plain(say('All of it is {spent}.', trick).text), plain(say('All of it is {spent}.').text))
  // Sums that make no sense have no result, so the sentence goes too.
  for (const [op, a, b] of [
    ['multiply', 'spent', 'earned'],
    ['add', 'spent', 'c2Count'],
    ['divide', 'spent', '0'],
    ['subtract', 'spent', 'nobody'],
    ['divide', 'spent', '1200'],
  ])
    assert.equal(say('It is {x}.', [{ id: 'x', about: 'x', op, a, b }]), null, op)
})

test('what cannot be checked is left out', () => {
  for (const good of [
    'Dining took {c2}, which is {c2Share} of your spending.',
    'You spent {c2Change} less on dining than last month.',
    'Dining and transport took {c2} and {c3}.',
    'An SIP is a fixed amount that goes into a fund every month.',
    'You could plan two dinners at home each week.',
    'If you cook more often, your dining costs could fall.',
    'Transport rose by {c3Change}, while dining fell by {c2Change}.',
    'I cannot see how much you spent at one shop.',
    'Last month it was {c2Before}.',
  ])
    assert.ok(say(good), good)
  for (const bad of [
    'You spent ₹4,800 on dining.',
    'You spent 4800 on dining, see {c2}.',
    'Dining took a third of your income, {c2}.',
    'Your spending doubled to {spent}.',
    'Dining rose by {c2Change}.',
    'Transport took {c2}.',
    'Dining took {c2} last month.',
    'You spent far too much on dining.',
    'Your income is very low.',
    'You should buy less, {c2}.',
    'You could invest in mutual funds with {free}.',
    'Put your savings into gold.',
    'This is guaranteed to work.',
    'See <a href="x">this</a> {spent}.',
    'More at https://x.test',
    'It is {nothing}.',
    'It is {spent.',
  ])
    assert.equal(say(bad), null, bad)
})

// Rent 8,000 as before, dining 4,800 (500 less), transport 4,200 (900 more), vegetables 2,400 (800 less), and fruit
// 1,600, which is new. Together that is 21,000, and 1,200 more than before.
test('only the largest is called the largest', () => {
  for (const right of [
    'Rent is your largest cost at {c1}.',
    'Your biggest expense was rent, {c1Share} of your spending.',
    'Rent at {c1} is the largest cost, while transport rose by {c3Change}.',
    'After rent, dining cost the most: {c2}.',
    'Dining is your largest everyday cost at {c2}.',
    'Apart from your regular bills, dining was the most expensive part, {c2}.',
    'Dining was the second largest category with {c2}.',
    'Dining is one of your largest costs at {c2}.',
    'Your largest costs were rent with {c1} and dining with {c2}.',
    'Fruit rose the most, by {c5Change}.',
    'Fruit rose the most, to {c5}.',
    'The largest increase was fruit, {c5Change} more than before.',
    'Vegetables fell the most, by {c4Change}.',
    'Fruit is your smallest category at {c5}.',
    'You buy dining most often, {c2Count} times.',
    'Most of your spending was necessary, {levelNecessaryShare}.',
    'Most of your spending went to rent and dining, {c1} and {c2}.',
    'Most of your income was kept, {kept}.',
    'Your largest single purchase was {largest}.',
    'Friday is your most expensive day at {dayTop} on average.',
    'You spend the most from Monday to Friday, {dayWeek} a day.',
  ])
    assert.ok(say(right), right)
  for (const wrong of [
    'Dining is your largest cost at {c2}.',
    'Dining, your biggest expense, took {c2}, while rent was {c1}.',
    'Dining is the largest cost, above rent at {c1}.',
    'After dining, transport cost the most: {c3}.',
    'Transport is your largest everyday cost at {c3}.',
    'Rent was the second largest category with {c1}.',
    'Transport was the second largest category with {c3}.',
    'Fruit is one of your largest costs at {c5}.',
    'Your largest costs were rent with {c1} and fruit with {c5}.',
    'Transport grew the most, by {c3Change}.',
    'Rent rose the most, to {c1}.',
    'Vegetables changed the most, by {c4Change}.',
    'Dining fell the most, by {c2Change}.',
    'Vegetables are your smallest category at {c4}.',
    'You pay rent most often, {c1Count} time.',
    'Most of your spending was moderate, {levelModerateShare}.',
    'Most of your spending went to rent, {c1}, which is {c1Share}.',
    'Most of your income went to rent, {c1}.',
    'You spend the most on weekends, {dayWeekend} a day.',
    'Dining is your largest expense.',
    'Your biggest cost is dining.',
    'Most of your money goes to dining.',
  ])
    assert.equal(say(wrong), null, wrong)
  for (const harmless of [
    'You could keep at least {freeDay} a day.',
    'At most {c2} went to dining.',
    'The easiest way is to cook at home on most days.',
    'The best way to save the most you can is to plan ahead.',
    'Cutting back where you spend the most could help.',
    'If dining is your largest cost, cooking at home could help.',
    'Dining took {c2}, and the most useful step could be one meal at home.',
  ])
    assert.ok(say(harmless.replace('{freeDay}', '{c3Each}')), harmless)
})

test('a sentence goes together with the one that it leans on', () => {
  const answer = (...texts) => {
    const sentences = texts.map((text) => ({ text, certain: true }))
    const made = openAnswer({ calculations: [], sentences, follow: [] }, facts)
    return made && plain(made.text)
  }
  const [wrong, leaning] = ['Dining is your largest cost at {c2}.', 'It fell by {c2Change}.']
  assert.equal(answer(wrong, leaning), null)
  assert.equal(
    answer(wrong, leaning, 'Rent took {c1}.', 'It did not change.'),
    'Rent took ₹8,000. It did not change.'
  )
  assert.equal(answer(wrong, 'This month you spent {spent}.'), 'This month you spent ₹21,000.')
})

test('an explanation knows what changed the most', () => {
  const points = (list, text) =>
    pointsFrom({ sentences: [{ text, certain: true }] }, withPlaces(list)).map((point) => plain(point.text))
  const change = (id, name, gap) => ({
    ...{ id, name, amount: Math.abs(gap) },
    direction: gap > 0 ? 'up' : 'down',
  })
  const spending = [
    change('total', 'All spending', 120000),
    change('part1', 'Fruit', 160000),
    change('part2', 'Transport', 90000),
    change('part3', 'Vegetables', -80000),
    { id: 'single', name: 'A larger purchase', amount: 70000 },
  ]
  const savings = [
    change('kept', 'Money kept', -100000),
    change('income', 'Money earned', -20000),
    change('everyday', 'Everyday spending', 90000),
    change('bills', 'Bills', 10000),
  ]
  const before = [
    { id: 'limit', name: 'The limit', amount: 100000 },
    { id: 'bills', name: 'Bills scheduled', amount: 60000 },
    { id: 'goals', name: 'Parts for savings goals', amount: 10000 },
  ]
  for (const [list, right] of [
    [spending, 'Fruit rose the most, by {part1}.'],
    [spending, 'Most of the change came from fruit, {part1} more.'],
    [spending, 'Most of the rise was a larger purchase of {single}.'],
    [spending, 'Vegetables fell the most, by {part3}.'],
    [savings, 'Everyday spending rose the most, by {everyday}.'],
    [savings, 'Most of the difference is everyday spending, {everyday} more.'],
    [before, 'Bills take the largest part of it, {bills}.'],
    [before, 'Most of the limit is needed for bills, {bills}.'],
  ])
    assert.equal(points(list, right).length, 1, right)
  for (const [list, wrong] of [
    [spending, 'Transport rose the most, by {part2}.'],
    [spending, 'The main reason is transport, {part2} more.'],
    [spending, 'Most of the change came from vegetables, {part3} less.'],
    [savings, 'Bills rose the most, by {bills}.'],
    [savings, 'Most of the difference is income, {income} less.'],
    [before, 'Goals take the largest part of it, {goals}.'],
  ])
    assert.equal(points(list, wrong).length, 0, wrong)
  // The largest carries a name and stays here. The second one does not take its place.
  const without = withPlaces(spending).filter(({ id }) => id !== 'part1')
  const text = 'Transport rose the most, by {part2}.'
  assert.equal(pointsFrom({ sentences: [{ text, certain: true }] }, without).length, 0)
})

test('a guess is shown as one, and insights always have a figure', () => {
  const answer = openAnswer(
    {
      calculations: [],
      sentences: [
        { text: 'Fruit grew the most, by {c5Change}.', certain: true },
        { text: 'A trip could be the reason.', certain: false },
      ],
      follow: ['Which trips?', 'javascript: https://x.test'],
    },
    facts
  )
  assert.equal(plain(answer.text), 'Fruit grew the most, by ₹1,600.')
  assert.deepEqual(answer.points, [{ text: ['A trip could be the reason.'], possible: true }])
  assert.deepEqual(answer.follow, ['Which trips?'])
  const items = insightsFrom(
    {
      calculations: [],
      items: [
        { kind: 'good', text: 'Life is good.', certain: true },
        { kind: 'watch', text: 'Fridays cost {dayTop} on average.', certain: true },
      ],
    },
    facts
  )
  assert.deepEqual(
    items.map(({ kind, text }) => [kind, plain(text)]),
    [['watch', 'Fridays cost ₹939 on average.']]
  )
})

test('a request fits into the free allowance, also with many categories', () => {
  const db = ledger()
  for (let i = 0; i < 40; i++) db.cats.push({ id: 'x' + i, name: `Category number ${i}`, level: 1 })
  const question = 'x'.repeat(600)
  const { lines, times } = picture({ db, today, question, names: [] })
  const earlier = Array(5).fill({ question: 'y'.repeat(160), answer: 'z'.repeat(260) })
  const size = (task, input) =>
    tokensIn(JSON.stringify([task.system, JSON.stringify(input), shapeOf(task.answer)])) + 150
  const names = db.cats.map(({ name }) => name)
  for (const [task, input] of [
    [chatTask(names), { question, times, figures: lines, earlier }],
    [chatTask(names, true), { question, times, figures: lines, earlier }],
    [insightTask, { question, times, figures: lines }],
    [nameTask(names), { words: 'x'.repeat(100) }],
  ]) {
    assert.ok(size(task, input) <= task.longest, `${task.name}: ${size(task, input)}`)
    // Two of them fit into one minute of one model, even at their longest.
    assert.ok(2 * (task.longest + task.most) <= 2 * free.tokensPerMinute, task.name)
  }
})
