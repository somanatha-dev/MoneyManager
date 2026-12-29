// What the AI may say about someone's money, without a server. The sentences are the kind a model really writes.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { picture } = require('./picture')
const { understand } = require('./understand')
const { chatTask, insightTask, openAnswer, insightsFrom } = require('./open')
const { nameTask } = require('./tasks')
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

test('a guess is shown as one, and insights always have a figure', () => {
  const answer = openAnswer(
    {
      calculations: [],
      sentences: [
        { text: 'Transport grew the most, by {c3Change}.', certain: true },
        { text: 'A trip could be the reason.', certain: false },
      ],
      follow: ['Which trips?', 'javascript: https://x.test'],
    },
    facts
  )
  assert.equal(plain(answer.text), 'Transport grew the most, by ₹900.')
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
