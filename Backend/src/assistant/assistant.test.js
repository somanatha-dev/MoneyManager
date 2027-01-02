const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { startTest, createClient, join: joinAs } = require('../db/testStore')
const { clean } = require('../db/cleaner')
const { reply } = require('../ai/fake')
const { blocked } = require('../ai/guard')
const { plain, evidence } = require('../../../Frontend/src/domain/evidence.js')
const { demoBills, sample } = require('../../../Frontend/tests/fixtures/ledger.js')

const why = 'Why did I spend more this month?'
/** What the AI sends back for a question: one of the app's own answers, or words of its own. */
const handed = (topic, more) => ({
  ...{ topic, period: 'none', category: 'none', priority: 'none' },
  ...{ calculations: [], sentences: [], follow: [], ...more },
})
const written = (sentences, more) =>
  handed('open', { sentences: sentences.map((text) => ({ text, certain: true })), ...more })
/** What a well-behaved model would say. Tests put something else here when they need it. */
const answers = {}
function good() {
  Object.assign(answers, {
    chat: () => handed('spending', { period: 'last month', category: 'Dining' }),
    insights: () => ({
      calculations: [{ id: 'calc1', about: 'saved with two fewer', op: 'multiply', a: 'c2Each', b: '2' }],
      items: [
        { kind: 'watch', text: 'Fruit is new this month: {c5} so far.', certain: true },
        { kind: 'idea', text: 'Two fewer dinners out could save about {calc1}.', certain: true },
        { kind: 'good', text: 'You kept 58 percent, well done.', certain: true },
        { kind: 'good', text: 'Everything looks fine.', certain: true },
      ],
    }),
    explain: () => ({
      sentences: [
        { text: 'Fruit stands out, it rose by {part1}.', certain: true },
        { text: 'It rose by 5 {total}', certain: true },
      ],
    }),
    name: () => ({ category: 'Fruit', icon: 'paw' }),
    read_entries: () => ({
      items: [
        { what: 'papaya', amount: '90', when: 'yesterday', type: 'expense', category: 'Fruit' },
        { what: 'made up', amount: '700', when: '', type: 'expense', category: 'unsure' },
      ],
    }),
    read_bills: () => ({
      items: [{ name: 'Milk card', amount: '900', when: '5th', about: false, months: 1 }],
    }),
  })
}

test('the assistant on a real server', async (t) => {
  good()
  const password = 'Test-' + randomUUID()
  const { config, store, boss, groq, close } = await startTest({
    ...{ answers, questionsPerMinute: 1000 },
    who: { email: 'asha@example.test', name: 'asha Test', password },
  })
  t.after(close)
  // How often somebody may ask is tested in services/rules.test.js.
  await store.rules.create({
    ...{ _id: 'all', revision: 1 },
    ...{ most: { answers: 1000, help: 1000 }, total: { answers: 1000, help: 1000 } },
  })
  const people = {}
  const key = () => randomUUID()
  const control = createClient(config)
  await control('auth/sessions', { email: boss.email, password: boss.password }, { status: 201 })

  async function join(name, ledger) {
    const person = createClient(config)
    const email = name + '@example.test'
    if (people.asha) await joinAs(control, person, { name, email, password })
    else await person('auth/sessions', { email, password }, { status: 201 })
    const { data } = await person('imports/validate', { ledger })
    await person('imports/' + data.importId + '/commit', { confirmed: true }, { status: 201 })
    person.email = email
    /** One question. Everything else about it is in `more`. */
    person.ask = async (question, more = {}, options = {}) =>
      (await person('assistant/turns', { key: key(), question, ...more }, options)).data
    return (people[name] = person)
  }
  const book = () => ({ ...sample(), bills: demoBills() })
  const other = book()
  other.rows = other.rows.filter((row) => row.type !== 'expense' || row.date < '2026-12-20')
  const asha = await join('asha', book())
  const ravi = await join('ravi', other)
  const set = (person, change) => person('assistant/settings', change, { method: 'PATCH' })
  const text = ({ turn }) => plain(turn.answer.text)
  const calls = () => groq.calls.length

  await t.test('it starts without AI, and nobody without an account gets in', async () => {
    const stranger = createClient(config)
    for (const path of ['assistant', 'assistant/conversations']) await stranger(path, null, { status: 401 })
    await stranger('assistant/turns', { key: key(), question: why }, { status: 401 })
    const { data } = await asha('assistant')
    assert.deepEqual(data, {
      settings: {
        on: true,
        cloud: false,
        automatic: false,
        history: true,
        suggest: true,
        observe: true,
        repeats: true,
      },
      cloud: { ready: true, reason: '' },
      left: {
        answers: { most: 1000, left: 1000, next: '2026-12-28' },
        help: { most: 1000, left: 1000, next: '2026-12-28' },
      },
      dismissed: [],
    })
    // A browser also needs the page's own token, and only for the account it belongs to.
    const forged = await fetch(config.origin + '/api/v1/assistant/turns', {
      method: 'POST',
      headers: { Origin: 'https://invalid.test', 'Content-Type': 'application/json' },
      body: '{}',
    })
    assert.equal(forged.status, 403)
  })

  let first
  await t.test('a question, its evidence, a follow-up, and the same chat after a reload', async () => {
    first = await asha.ask(why)
    assert.match(text(first), /You spent ₹1,200 more in December than from 1 to 27 Nov/)
    assert.equal(first.turn.answer.explain, undefined)
    const { filter, count, total } = first.turn.answer.rows
    const rows = evidence(asha.db, filter)
    assert.deepEqual([rows.length, rows.reduce((a, r) => a + r.amount, 0)], [count, total])

    const conversation = first.conversation.id
    const food = await asha.ask('How much did I spend on food this month?', {
      conversation,
      scope: first.scope,
    })
    const before = await asha.ask('What about last month?', { conversation, scope: food.scope })
    const dining = await asha.ask('Only restaurants.', { conversation, scope: before.scope })
    assert.deepEqual(
      [food, before, dining].map(({ turn }) => turn.answer.rows.total),
      [880000, 850000, 530000]
    )

    // Another device reads the same chat, with what it is about.
    const { data } = await asha('assistant/conversations/' + conversation)
    assert.deepEqual(
      data.turns.map(({ question }) => question),
      [why, 'How much did I spend on food this month?', 'What about last month?', 'Only restaurants.']
    )
    assert.deepEqual(data.conversation.scope, dining.scope)
    assert.deepEqual(data.turns[3].answer, dining.turn.answer)
    const list = (await asha('assistant/conversations')).data.conversations
    assert.deepEqual(
      list.map(({ title, turns }) => [title, turns]),
      [[why, 4]]
    )
    assert.equal(calls(), 0)
  })

  await t.test('two people get their own answers, and neither can touch the other’s chat', async () => {
    const hers = await asha.ask('How much did I spend this month?')
    const his = await ravi.ask('How much did I spend this month?')
    assert.notEqual(hers.turn.answer.rows.total, his.turn.answer.rows.total)
    const chat = 'assistant/conversations/' + first.conversation.id
    await ravi(chat, null, { status: 404 })
    await ravi(chat, { title: 'Mine' }, { method: 'PATCH', status: 404 })
    await ravi(chat, null, { method: 'DELETE', status: 404 })
    await ravi(
      'assistant/turns/' + first.turn.id + '/feedback',
      { useful: true },
      { method: 'PUT', status: 404 }
    )
    await ravi('assistant/turns/' + first.turn.id + '/explanation', {}, { status: 404 })
    await ravi.ask('And now?', { conversation: first.conversation.id }, { status: 404 })
    assert.equal((await ravi('assistant/conversations')).data.conversations.length, 1)
    // An administrator manages accounts. That gives no way to read anyone's chat.
    const id = (await ravi('assistant/conversations')).data.conversations[0].id
    await asha('assistant/conversations/' + id, null, { status: 404 })
  })

  await t.test('an answer changes with the entries, and says which entries it was from', async () => {
    const before = await asha.ask('How much did I spend on dining this month?')
    const added = await asha('entries', {
      type: 'expense',
      amount: 100000,
      cat: 'food',
      level: 1,
      date: '2026-12-27',
      time: '11:00',
    })
    const after = await asha.ask('How much did I spend on dining this month?')
    assert.equal(after.turn.answer.rows.total - before.turn.answer.rows.total, 100000)
    assert.equal(after.turn.revision, added.meta.revision)
    assert.ok(before.turn.revision < after.turn.revision)
    await asha('operations/' + added.meta.operation + '/undo', {})
  })

  await t.test('the same question twice is one question', async () => {
    const body = { key: key(), question: 'How much did I spend this month?' }
    const before = await store.turns.countDocuments()
    const both = await Promise.all([1, 2].map(() => asha('assistant/turns', body, { status: [200, 409] })))
    const again = await asha('assistant/turns', body)
    assert.equal(await store.turns.countDocuments(), before + 1)
    const done = both.filter(({ data }) => data)
    assert.ok(done.length >= 1 && done.every(({ data }) => data.turn.id === again.data.turn.id))
    assert.deepEqual(again.data.turn.answer, done[0].data.turn.answer)
  })

  await t.test('unknown fields, foreign categories and long questions are refused or dropped', async () => {
    for (const body of [
      { question: why },
      { key: key(), question: '' },
      { key: key(), question: 'x'.repeat(601) },
      { key: key(), question: why, owner: 'someone' },
      { key: key(), question: why, scope: { topic: 'spending', total: 5 } },
      { key: key(), question: why, scope: { $where: '1' } },
      { key: key(), question: why, model: 'other' },
    ])
      await asha('assistant/turns', body, { status: 422 })
    const { scope } = await asha.ask('What about last month?', {
      scope: { topic: 'spending', cats: ['nobody'], name: 'Secret', from: '2026-12-01', to: '2026-12-27' },
    })
    assert.equal(scope.cats, undefined)
    assert.equal(scope.name, undefined)
  })

  // ---- With AI

  await t.test('with permission, sentences are added to figures that are already there', async () => {
    assert.equal((await set(asha, { cloud: true })).data.settings.cloud, true)
    const agreed = (await store.users.findOne({ email: asha.email }).lean()).assistant
    assert.ok(agreed.agreed && agreed.automatic)
    // Whoever agreed to an older text is asked again.
    await store.users.updateOne({ email: asha.email }, { $set: { 'assistant.terms': 1 } })
    assert.equal((await asha('assistant')).data.settings.cloud, false)
    await set(asha, { cloud: true })
    const { turn } = await asha.ask(why)
    assert.equal(turn.answer.explain, 'wait')
    assert.equal(calls(), 0)
    const path = 'assistant/turns/' + turn.id + '/explanation'
    // Two tabs, or a page that asks twice, still make one request.
    const [a, b] = await Promise.all([asha(path, {}), asha(path, {})])
    assert.deepEqual(a.data, {
      explain: 'done',
      points: [{ text: ['Fruit stands out, it rose by ', { money: 160000 }, '.'], possible: false }],
    })
    assert.deepEqual(b.data, a.data)
    assert.deepEqual((await asha(path, {})).data, a.data)
    assert.equal(calls(), 1)
    const kept = (await store.turns.findById(turn.id).lean()).answer
    assert.deepEqual([kept.explain, kept.points], ['done', a.data.points])

    const [sent] = groq.calls
    assert.equal(sent.model, 'openai/gpt-oss-120b')
    const all = JSON.stringify(sent.body)
    for (const secret of ['asha', 'Test', 'Aarav', 'Outstation', 'Metro recharge', String(turn.id)])
      assert.ok(!all.includes(secret), secret)
    assert.deepEqual(Object.keys(sent.input), ['question', 'facts'])
  })

  await t.test('the same figures are not explained twice, new ones are', async () => {
    const explain = async (person = asha) => {
      const { turn } = await person.ask(why)
      return (await person('assistant/turns/' + turn.id + '/explanation', {})).data
    }
    await explain()
    assert.equal(calls(), 1)
    const added = await asha('entries', {
      type: 'expense',
      amount: 5000,
      cat: 'food',
      level: 1,
      date: '2026-12-27',
      time: '12:00',
    })
    assert.equal((await explain()).explain, 'done')
    assert.equal(calls(), 2)
    await asha('operations/' + added.meta.operation + '/undo', {})
    // An answer from before a change is not explained with old figures.
    const { turn } = await asha.ask(why)
    await asha('entries', {
      type: 'expense',
      amount: 700,
      cat: 'food',
      level: 1,
      date: '2026-12-27',
      time: '12:30',
    })
    assert.deepEqual((await asha('assistant/turns/' + turn.id + '/explanation', {})).data, {
      explain: 'none',
      notice: 'changed',
    })
    assert.equal(calls(), 2)
  })

  await t.test(
    'an unclear question is read by AI, only from a fixed list, and only with permission',
    async () => {
      const unclear = 'gimme the scoop about eating stuff pls'
      const without = await ravi.ask(unclear)
      assert.match(text(without), /I am not sure what you mean/)
      assert.equal(calls(), 2)
      const { turn } = await asha.ask(unclear)
      assert.equal(calls(), 3)
      assert.match(text({ turn }), /on Dining in November/)
      assert.equal(turn.answer.by, undefined)
      answers.chat = () => handed('pay_everyone')
      const bad = await asha.ask('zork the flibber')
      assert.match(text(bad), /did not match your entries, so I am not showing it/)
      good()
    }
  )

  await t.test('an open question gets an answer written by AI, with our figures only', async () => {
    await store.aibudget.deleteMany({})
    const question = 'How can I spend less on eating out?'
    // Without permission nothing is sent, and no other question is answered in its place.
    let before = calls()
    const without = await ravi.ask(question)
    assert.match(text(without), /^I need AI for a question like this\. You can switch it on/)
    assert.deepEqual(without.turn.answer.action.to, { open: 'assist', with: { view: 'settings' } })
    assert.equal(calls(), before)

    answers.chat = () =>
      written(
        [
          'Dining took {c2} in {c2Count} visits.',
          'Two fewer a week could save about {calc1} a month.',
          'You spent 9999 on it last year.',
          'Your dining spending is a real problem.',
        ],
        {
          calculations: [{ id: 'calc1', about: 'eight visits', op: 'multiply', a: 'c2Each', b: '8' }],
          follow: ['What else could I cut?', '<b>x</b>'],
        }
      )
    const { turn, conversation, scope } = await asha.ask(question)
    const { answer } = turn
    assert.equal(calls(), before + 1)
    const { model, input, body } = groq.calls.at(-1)
    assert.equal(model, 'openai/gpt-oss-120b')
    assert.equal(answer.by, 'ai')
    assert.equal(scope.topic, 'open')
    const dining = evidence(asha.db, {
      from: '2026-12-01',
      to: '2026-12-27',
      cats: ['food'],
      types: ['expense'],
    })
    const all = dining.reduce((sum, { amount }) => sum + amount, 0)
    const each = Math.round(all / dining.length / 100) * 100
    const saved = Math.round((each * 8) / 100) * 100
    assert.deepEqual(answer.text, [
      ...['Dining took ', { money: all }, ` in ${dining.length} visits. Two fewer a week could save about `],
      ...[{ money: saved }, ' a month.'],
    ])
    const [sum, own] = answer.metrics
    assert.deepEqual([sum.name, sum.value, sum.how], ['Eight visits', saved, [{ money: each }, ' × ', '8']])
    assert.deepEqual([own.value, own.filter.cats], [all, ['food']])
    assert.deepEqual(answer.follow, ['What else could I cut?'])
    // Totals only: no description, no name, no address.
    const sent = JSON.stringify(body)
    for (const secret of ['asha', 'Aarav', 'Outstation', 'Dinner out', 'Metro recharge', String(turn.id)])
      assert.ok(!sent.includes(secret), secret)
    assert.deepEqual(Object.keys(input), ['times', 'figures', 'earlier', 'question'])

    // What comes next knows what was said.
    answers.chat = () => written(['Cooking at home once more a week could help.'])
    // The app sends the subject of a chat back the way it was stored.
    const stored = (await asha('assistant/conversations/' + conversation.id)).data.conversation.scope
    assert.deepEqual(stored, scope)
    const next = await asha.ask('Tell me more', { conversation: conversation.id, scope: stored })
    assert.equal(next.turn.answer.by, 'ai')
    const said = groq.calls.at(-1).input.earlier.at(-1)
    assert.equal(said.question, question)
    assert.match(said.answer, /^Dining took ₹[\d,]+ in/)

    // "Tell me more" a second time goes on from what was said since, so it is a question of its own.
    before = calls()
    await asha.ask('Tell me more', { conversation: conversation.id, scope })
    assert.equal(calls(), before + 1)
    await store.aibudget.deleteMany({})
    good()
  })

  await t.test('an answer of the app can be asked for from the AI instead', async () => {
    const question = 'How much did I spend this month?'
    let before = calls()
    const { turn } = await asha.ask(question)
    assert.deepEqual([turn.answer.by, calls()], [undefined, before])
    answers.chat = () => written(['You spent {spent}, which is {spentShare} of your income.'])
    const other = await asha.ask(question, { ai: true })
    assert.equal(other.turn.answer.by, 'ai')
    assert.match(text(other), /^You spent ₹[\d,]+, which is \d+% of your income\.$/)
    // It cannot hand the question back.
    assert.deepEqual(groq.calls.at(-1).body.response_format.json_schema.schema.properties.topic.enum, [
      'open',
    ])
    await ravi.ask(question, { ai: true }, { status: 403 })
    await store.aibudget.deleteMany({})
    good()
  })

  await t.test('AI remembers the last five questions of today, from all chats of one person', async () => {
    await store.aibudget.deleteMany({})
    answers.chat = () => written(['Cooking at home once more a week could help.'])
    const owner = (await store.users.findOne({ email: asha.email }).lean())._id
    /** What goes along with a new question. */
    const known = async (more) => {
      await asha.ask('How can I spend less on eating out?', more)
      return groq.calls.at(-1).input.earlier
    }
    for (const day of [12, 13, 14, 15, 16, 17]) await asha.ask(`How much did I spend on ${day} December?`)
    const five = await known()
    assert.deepEqual(
      five.map(({ question }) => question),
      [13, 14, 15, 16, 17].map((day) => `How much did I spend on ${day} December?`)
    )
    // Answers of the app count as well, with their amounts, but never with the description of an entry.
    const largest = await asha.ask('What are my largest expenses this month?')
    const [dinner] = asha.db.rows.filter(({ note }) => note && text(largest).includes(note))
    assert.ok(dinner)
    const last = (await known()).at(-1)
    assert.match(last.answer, /^Your largest expense in December was an entry, ₹[\d,]+/)
    // Nobody else's, and nothing that was deleted.
    await set(ravi, { cloud: true })
    await ravi.ask('How can I spend less on eating out?')
    assert.ok(!JSON.stringify(groq.calls.at(-1).input.earlier).includes('largest'))
    await asha('assistant/conversations/' + largest.conversation.id, null, { method: 'DELETE' })
    assert.ok(!JSON.stringify(await known()).includes('largest'))
    // A new day starts empty, also for a chat that goes on.
    await store.turns.updateMany({ owner }, { $set: { at: new Date('2026-12-26T18:29:00Z') } })
    assert.deepEqual(await known(), [])

    // Someone who does not keep chats is remembered too, and still nothing is written down.
    await set(ravi, { history: false })
    await store.turns.deleteMany({ question: { $exists: true }, owner: { $ne: owner } })
    await ravi.ask('How much did I spend on 12 December?')
    await ravi.ask('How can I spend less on eating out?')
    assert.deepEqual(
      groq.calls.at(-1).input.earlier.map(({ question }) => question),
      ['How much did I spend on 12 December?']
    )
    assert.equal(await store.turns.countDocuments({ question: { $exists: true }, owner: { $ne: owner } }), 0)
    await set(ravi, { history: true, cloud: false })
    await store.aibudget.deleteMany({})
    good()
  })

  await t.test('a limit is an ordinary answer that says when to come back', async () => {
    const question = 'How can I spend less on eating out?'
    for (const [refusal, said, options] of [
      [
        () => reply(429, {}, { 'retry-after': '20' }),
        /^The AI limit for this minute is reached\. Please try again in a minute\.$/,
        [question],
      ],
      [
        () => reply(429, 'Rate limit reached for requests per day (RPD)', {}),
        /^Today’s AI limit is reached\. Please try again tomorrow\./,
        ['How much did I spend this month?', 'What is due before payday?', 'Why did my spending change?'],
      ],
    ]) {
      await store.aibudget.deleteMany({})
      answers.chat = refusal
      const { turn } = await asha.ask(question)
      assert.equal(turn.state, 'done')
      assert.match(text({ turn }), said)
      assert.deepEqual(turn.answer.options, options)
      // Questions that need no AI are answered all the same.
      assert.match(text(await asha.ask('How much did I spend this month?')), /^You spent ₹/)
    }
    await store.aibudget.deleteMany({})
    good()
  })

  await t.test('insights come by themselves, and again after a change, but not all the time', async () => {
    const period = { from: '2026-12-01', to: '2026-12-31' }
    let before = calls()
    assert.deepEqual((await ravi('assistant/insights', { ...period, ask: true })).data, { problem: 'cloud' })
    // Only a look, for someone who does not want AI to do anything by itself.
    await set(asha, { automatic: false })
    assert.deepEqual((await asha('assistant/insights', period)).data, { items: null })
    assert.equal(calls(), before)
    await set(asha, { automatic: true })
    const { data } = await asha('assistant/insights', period)
    // Two of the four could be checked.
    assert.deepEqual(
      data.items.map(({ kind, text }) => [kind, plain(text)]),
      [
        ['watch', 'Fruit is new this month: ₹1,600 so far.'],
        ['idea', data.items[1] && plain(data.items[1].text)],
      ]
    )
    assert.deepEqual(data.items[1].figures[0].how[1], ' × ')
    // The page can be opened as often as someone likes, and that reads no entries. The rest of the month is not there yet.
    t.mock.method(store.entries, 'find', () => assert.fail('The entries were read.'))
    assert.deepEqual((await asha('assistant/insights', period)).data, data)
    t.mock.restoreAll()
    assert.deepEqual(
      (await asha('assistant/insights', { ...period, to: '2026-12-27', ask: true })).data,
      data
    )
    assert.equal(calls(), before + 1)

    // After a change they stay for a while, unless somebody taps.
    const spend = (amount) =>
      asha('entries', {
        ...{ type: 'expense', amount, cat: 'food', level: 1, date: '2026-12-27', time: '14:00' },
      })
    await spend(4100)
    assert.deepEqual((await asha('assistant/insights', period)).data, data)
    assert.equal(calls(), before + 1)
    const fresh = (await asha('assistant/insights', { ...period, ask: true })).data
    assert.ok(fresh.revision > data.revision)
    assert.equal(calls(), before + 2)
    // What is there is kept when there is no room for more.
    await spend(4200)
    answers.insights = () => reply(429, {}, { 'retry-after': '20' })
    assert.deepEqual((await asha('assistant/insights', { ...period, ask: true })).data, {
      ...fresh,
      problem: 'minute',
    })
    before = calls()
    assert.deepEqual(
      (await asha('assistant/insights', { from: '2026-10-01', to: '2026-10-31', ask: true })).data,
      { problem: 'few' }
    )
    await asha('assistant/insights', { from: '2026-12-31', to: '2026-12-01' }, { status: 422 })
    assert.equal(calls(), before)
    await store.aibudget.deleteMany({})
    good()
  })

  await t.test('when Groq fails, the figures stay and no model is asked twice', async () => {
    let amount = 1100
    const explain = async () => {
      // A new figure each time, so that nothing comes from memory.
      await asha('entries', {
        type: 'expense',
        amount: (amount += 100),
        cat: 'food',
        level: 1,
        date: '2026-12-26',
        time: '12:30',
      })
      const result = await asha.ask(why)
      const { data } = await asha('assistant/turns/' + result.turn.id + '/explanation', {})
      return { ...result, data }
    }
    // How often it is sent: to both models when one of them gave nothing that can be shown, and once when nobody can.
    for (const [answer, notice, sent] of [
      [() => reply(500, 'down'), 'provider', 2],
      [() => reply(429, {}, { 'retry-after': '30' }), 'minute', 2],
      [() => reply(401, {}), 'auth', 1],
      [() => reply(200, 'no json'), 'invalid', 2],
      [() => ({ sentences: [{ text: 'You spent 99,999 more.', certain: true }] }), 'invalid', 2],
      [() => ({ sentences: [{ text: 'x', certain: true }], tool: 'pay' }), 'invalid', 2],
    ]) {
      await store.aibudget.deleteMany({})
      const before = calls()
      answers.explain = answer
      const { turn, data } = await explain()
      assert.deepEqual(data, { explain: 'none', notice })
      assert.match(text({ turn }), /more in December/)
      assert.equal(calls(), before + sent)
      assert.equal((await asha('assistant/turns/' + turn.id + '/explanation', {})).data.explain, 'none')
      assert.equal(calls(), before + sent)
    }
    good()
    // While it rests, questions are answered without it and saying so costs nothing.
    answers.explain = () => reply(401, {})
    await store.aibudget.deleteMany({})
    await explain()
    const before = calls()
    const resting = await asha.ask('Why are my savings down?')
    assert.deepEqual(
      [resting.turn.answer.explain, resting.turn.answer.notice, calls()],
      ['none', 'auth', before]
    )
    assert.deepEqual((await asha('assistant')).data.cloud, { ready: false, reason: 'auth' })
    // Everything by hand works as always.
    await asha('entries', {
      type: 'expense',
      amount: 9900,
      cat: 'food',
      level: 1,
      date: '2026-12-26',
      time: '13:30',
    })
    await store.aibudget.deleteMany({})
    good()
  })

  await t.test('stopping a question leaves no answer behind', async () => {
    answers.chat = () => 'wait'
    const control = new AbortController()
    const { token } = (await asha('auth/sessions', { email: asha.email, password }, { status: 201 })).data
    const asked = fetch(config.origin + '/api/v1/assistant/turns', {
      method: 'POST',
      signal: control.signal,
      headers: { 'X-Client': 'native', 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ key: 'stopped-question', question: 'whatever flibber zork' }),
    })
    setTimeout(() => control.abort(), 300)
    await assert.rejects(asked)
    let turn
    for (let i = 0; i < 40 && turn?.state !== 'stopped'; i++) {
      await new Promise((resolve) => setTimeout(resolve, 50))
      turn = await store.turns.findOne({ key: 'stopped-question' }).lean()
    }
    assert.deepEqual(
      [turn.state, turn.answer, turn.question, turn.conversation],
      ['stopped', undefined, undefined, undefined]
    )
    // The chat that was begun for it goes a moment later.
    const begun = () => store.conversations.exists({ title: 'whatever flibber zork' })
    for (let i = 0; i < 100 && (await begun()); i++) await new Promise((resolve) => setTimeout(resolve, 50))
    assert.ok(!(await begun()))
    await store.aibudget.deleteMany({})
    good()
  })

  await t.test('switched off means off', async () => {
    const before = calls()
    const { turn } = await asha.ask('Why are my savings down?')
    assert.equal((await set(asha, { cloud: false })).data.settings.cloud, false)
    // The answer was waiting to be explained when the permission was taken back.
    assert.deepEqual((await asha('assistant/turns/' + turn.id + '/explanation', {})).data, {
      explain: 'none',
      notice: 'off',
    })
    assert.equal((await asha('assistant/category', { text: 'papaya' })).data.problem, 'off')
    assert.equal((await asha('assistant/icon', { name: 'papaya' })).data.problem, 'off')
    assert.equal((await asha('assistant/read', { text: 'papaya 90', kind: 'entries' })).data.problem, 'off')
    await set(asha, { on: false })
    await asha.ask(why, {}, { status: 403 })
    await asha('assistant/category', { text: 'papaya' }, { status: 403 })
    assert.equal(calls(), before)
    await set(asha, { on: true })
  })

  // ---- Changes to confirm

  await t.test('a proposal is saved once, whoever clicks and how often', async () => {
    const { turn, conversation } = await asha.ask('₹850 fruit yesterday and ₹120 auto today')
    const { id, kind, draft, state } = turn.answer.proposal
    assert.deepEqual([kind, state, draft.rows.length], ['entries', 'open', 2])
    const rows = asha.db.rows.length
    const entries = draft.rows.map(({ id: entry, raw, note, date, cat, level }) => ({
      id: entry,
      type: 'expense',
      amount: Number(raw) * 100,
      note,
      date,
      time: '12:00',
      cat,
      level,
    }))
    const path = 'assistant/proposals/' + id + '/confirm'
    // Without the revision, with an old one, or as somebody else, nothing happens.
    await asha(path, { entries }, { status: 412, version: 1 })
    await ravi(path, { entries }, { status: 404 })
    await asha(path, { entries: [] }, { status: 422 })
    // One bad row keeps all of them out.
    await asha(path, { entries: [entries[0], { ...entries[1], cat: 'nobody' }] }, { status: 404 })
    assert.equal((await asha('ledger/changes?since=')).data.ledger.rows.length, rows)

    const once = key()
    const [a, b] = await Promise.all([
      asha(path, { entries }, { key: once, status: [200, 409, 412] }),
      asha(path, { entries }, { key: once, status: [200, 409, 412] }),
    ])
    assert.ok(a.data || b.data)
    await asha.sync()
    assert.equal(asha.db.rows.length, rows + 2)
    await asha(path, { entries }, { status: 409 })
    assert.equal((await asha('ledger/changes?since=')).data.ledger.rows.length, rows + 2)
    assert.equal(
      (await asha('assistant/conversations/' + conversation.id)).data.turns[0].answer.proposal.state,
      'done'
    )

    // Undone, it can be confirmed again.
    await asha('operations/' + once + '/undo', {})
    assert.equal(asha.db.rows.length, rows)
    assert.equal(
      (await asha('assistant/conversations/' + conversation.id)).data.turns[0].answer.proposal.state,
      'open'
    )
    await asha('assistant/proposals/' + id + '/cancel', {})
    await asha(path, { entries }, { status: 409 })
    assert.equal(asha.db.rows.length, rows)
  })
  await t.test('goals, budgets, bills and remembered categories are saved by the same rules', async () => {
    const confirm = async (question, body, options) => {
      const { turn } = await asha.ask(question)
      return asha(
        'assistant/proposals/' + turn.answer.proposal.id + '/confirm',
        body(turn.answer.proposal.draft),
        options
      )
    }
    await confirm('Save ₹80,000 for a laptop at ₹5,000 monthly.', (draft) => draft)
    assert.deepEqual(
      asha.db.goals.map(({ name, target, monthly, saved }) => [name, target, monthly, saved]),
      [['Laptop', 8000000, 500000, 0]]
    )
    const [goal] = asha.db.goals
    await asha('goals/' + goal.id, { add: 500000 }, { method: 'PATCH' })
    assert.deepEqual([asha.db.goals[0].saved, asha.db.goals[0].last], [500000, '2026-12'])
    assert.match(text(await asha.ask('how is my laptop goal doing')), /₹5,000 of ₹80,000.*15 more months/)

    await asha('categories', { id: 'fit', name: 'Health & Fitness', level: 0 })
    await confirm('remember whey protein as Health & Fitness', (draft) => draft)
    assert.deepEqual(
      asha.db.hints.map(({ words, cat }) => [words, cat]),
      [['whey protein', 'fit']]
    )
    const { turn } = await asha.ask('whey protein 2000 today')
    assert.deepEqual(
      turn.answer.proposal.draft.rows.map(({ cat, source }) => [cat, source]),
      [['fit', 'Remembered for “whey protein”']]
    )
    await asha('hints/' + asha.db.hints[0].id, null, { method: 'DELETE' })
    assert.deepEqual(asha.db.hints, [])

    await confirm('set my limit to 22000', ({ since, budget, fixed }) => ({ plan: { since, budget, fixed } }))
    assert.equal(asha.db.plans.find(({ since }) => since === '2027-01').budget, 2200000)

    await confirm('Wi-Fi ₹799 monthly on the 29th, gym ₹1,500 every 3 months from 10 jan', ({ bills }) => ({
      bills: bills.map(({ unsaid, ...b }) => ({ ...b, cat: b.cat || undefined })),
    }))
    assert.deepEqual(
      asha.db.bills.slice(-2).map(({ name, amount, interval, start }) => [name, amount, interval, start]),
      [
        ['Wi-Fi', 79900, 1, '2026-12-29'],
        ['Gym', 150000, 3, '2027-01-10'],
      ]
    )
    // A bill that is paid from a sentence counts once, on the day it was paid.
    const wifi = asha.db.bills.at(-2)
    await confirm('paid 799 for wi-fi', ({ rows }) => ({
      entries: [
        {
          id: rows[0].id,
          type: 'expense',
          amount: 79900,
          date: '2026-12-27',
          time: '16:00',
          bill: { id: wifi.id, original: '2026-12-29' },
        },
      ],
    }))
    assert.equal(asha.db.rows.filter((row) => row.bill?.series === wifi.id).length, 1)
  })

  // ---- History

  await t.test('chats can be renamed, rated, searched for and deleted for good', async () => {
    const { conversation, turn } = await asha.ask('How much cash do I have?')
    const path = 'assistant/conversations/' + conversation.id
    await asha(path, { title: 'My cash' }, { method: 'PATCH' })
    await asha('assistant/turns/' + turn.id + '/feedback', { useful: false }, { method: 'PUT' })
    const { data } = await asha(path)
    assert.deepEqual([data.conversation.title, data.turns[0].useful], ['My cash', false])
    // Found by its name, by its question, and not by anybody else.
    const search = async (person, words) =>
      (await person('assistant/conversations/search', { text: words })).data.conversations
    assert.deepEqual(
      (await search(asha, 'my CASH')).map(({ id }) => id),
      [conversation.id]
    )
    assert.ok((await search(asha, 'do i have?')).some(({ id }) => id === conversation.id))
    assert.deepEqual(await search(asha, '.*'), [])
    assert.deepEqual(await search(ravi, 'my cash'), [])
    await asha(path, null, { method: 'DELETE' })
    await asha(path, null, { status: 404 })
    assert.equal(await store.turns.countDocuments({ conversation: conversation.id }), 0)
    await asha.ask('And now?', { conversation: conversation.id }, { status: 404 })
  })

  await t.test('a chat that is deleted while it answers does not come back', async () => {
    await store.aibudget.deleteMany({})
    await set(asha, { cloud: true })
    const others = (await ravi('assistant/conversations')).data.conversations
    assert.ok(others.length)
    let release
    answers.chat = () => new Promise((resolve) => (release = resolve))
    const asked = asha.ask('zork flibber once more', {}, { status: 404 })
    for (let i = 0; !release && i < 200; i++) await new Promise((resolve) => setTimeout(resolve, 20))
    await asha('assistant/conversations', null, { method: 'DELETE' })
    release(handed('cash'))
    await asked
    assert.deepEqual((await asha('assistant/conversations')).data.conversations, [])
    const mine = { owner: (await store.users.findOne({ email: asha.email }).lean())._id }
    assert.deepEqual(
      [await store.turns.countDocuments(mine), await store.proposals.countDocuments(mine)],
      [0, 0]
    )
    assert.deepEqual((await ravi('assistant/conversations')).data.conversations, others)
    await set(asha, { cloud: false })
    good()
  })

  await t.test('without a history, nothing that was said is written down', async () => {
    await set(asha, { history: false })
    const body = { key: key(), question: 'How much did I spend on fruit this month?' }
    const { data } = await asha('assistant/turns', body)
    assert.equal(data.conversation, null)
    assert.match(text(data), /on Fruit in December/)
    const follow = await asha.ask('What about last month?', { scope: data.scope })
    assert.match(text(follow), /Nothing is recorded for Fruit in November/)
    assert.equal((await asha('assistant/turns', body, { status: 409 })).error.code, 'NOT_KEPT')
    const kept = await store.turns.find({ key: body.key }).lean()
    assert.equal(kept.length, 1)
    assert.deepEqual(Object.keys(kept[0]).sort(), [
      '_id',
      'at',
      'expires',
      'key',
      'ledger',
      'owner',
      'revision',
      'state',
    ])
    assert.deepEqual((await asha('assistant/conversations')).data.conversations, [])
    await set(asha, { history: true })
  })

  await t.test('dismissed observations stay away, for this person only', async () => {
    await asha('assistant/dismissals/' + encodeURIComponent('repeat:café-latte'), {}, { method: 'PUT' })
    await asha('assistant/dismissals/' + encodeURIComponent('repeat:café-latte'), {}, { method: 'PUT' })
    await asha('assistant/dismissals/' + encodeURIComponent('a b$'), {}, { method: 'PUT', status: 422 })
    assert.deepEqual((await asha('assistant')).data.dismissed, ['repeat:café-latte'])
    assert.deepEqual((await ravi('assistant')).data.dismissed, [])
    await asha('assistant/dismissals/' + encodeURIComponent('repeat:café-latte'), null, { method: 'DELETE' })
    assert.deepEqual((await asha('assistant')).data.dismissed, [])
  })

  // ---- Small jobs

  await t.test(
    'the smaller model suggests a category or takes a sentence apart, and copies only',
    async () => {
      await store.aibudget.deleteMany({})
      await set(asha, { cloud: true })
      const before = calls()
      // A category and an icon for the same words, also at the same moment, are one request.
      const words = 'papaya from Aarav'
      const [cat, icon] = await Promise.all([
        asha('assistant/category', { text: words }),
        asha('assistant/icon', { name: words[0].toUpperCase() + words.slice(1) }),
      ])
      assert.deepEqual([cat.data, icon.data], [{ cat: 'fruit' }, { icon: 'paw' }])
      assert.deepEqual((await asha('assistant/category', { text: words })).data, { cat: 'fruit' })
      assert.equal(calls(), before + 1)
      const { model, input } = groq.calls.at(-1)
      assert.equal(model, 'openai/gpt-oss-20b')
      // Either of the two can be first, and one of them has a capital letter.
      assert.deepEqual({ ...input, words: input.words.toLowerCase() }, { words: 'papaya from someone' })
      // What runs by itself has a switch of its own.
      await set(asha, { automatic: false })
      for (const [path, body] of [
        ['category', { text: 'guava' }],
        ['icon', { name: 'guava' }],
      ])
        assert.equal((await asha('assistant/' + path, { ...body, automatic: true })).data.problem, 'off')
      assert.equal(calls(), before + 1)
      await set(asha, { automatic: true })
      assert.deepEqual((await asha('assistant/icon', { name: 'guava', automatic: true })).data, {
        icon: 'paw',
      })
      // "tag" is what every category has without a suggestion.
      answers.name = () => ({ category: 'unsure', icon: 'tag' })
      assert.deepEqual((await asha('assistant/icon', { name: 'Zorkel' })).data, { icon: null })
      assert.deepEqual((await asha('assistant/category', { text: 'Zorkel' })).data, { cat: null })
      answers.name = () => ({ category: 'Invented', icon: 'paw' })
      assert.deepEqual((await asha('assistant/category', { text: 'qwerty' })).data, {
        cat: null,
        problem: 'invalid',
      })
      good()
      const read = await asha('assistant/read', {
        text: 'yesterday some papaya for 90 or so',
        kind: 'entries',
      })
      assert.deepEqual(
        read.data.items.map(({ note, raw, date, cat }) => [note, raw, date, cat]),
        [['Papaya', '90', '2026-12-26', 'fruit']]
      )
      await store.aibudget.deleteMany({})
      const bills = await asha('assistant/read', { text: 'the milk card is 900 on the 5th', kind: 'bills' })
      assert.deepEqual(
        bills.data.items.map(({ name, amount, interval, start }) => [name, amount, interval, start]),
        [['Milk card', 90000, 1, '2027-01-05']]
      )
    }
  )

  await t.test('a category named after a lender stays on the server too', async () => {
    await store.aibudget.deleteMany({})
    const renamed = await asha('categories/fruit', { name: 'Aarav' }, { method: 'PATCH' })
    const { conversation, turn } = await asha.ask(why)
    assert.match(plain(turn.answer.text), /Aarav rose the most, by ₹1,600\./)
    answers.explain = ({ facts }) => ({
      sentences: [{ text: `What stands out is {${facts[0].id}}.`, certain: true }],
    })
    const before = calls()
    await asha('assistant/turns/' + turn.id + '/explanation', {})
    assert.equal(calls(), before + 1)
    const { input } = groq.calls.at(-1)
    assert.ok(input.facts.length > 1)
    assert.ok(!JSON.stringify(input).includes('Aarav'))
    good()
    await asha('assistant/conversations/' + conversation.id, null, { method: 'DELETE' })
    await asha('operations/' + renamed.meta.operation + '/undo', {})
  })

  // ---- Backups and other ledgers

  await t.test('a restored backup starts without the old chats, and undo brings both back', async () => {
    await asha.ask('How much cash do I have?')
    const backup = (await asha('backups/export')).ledger
    assert.ok(!JSON.stringify(backup).includes('How much cash'))
    assert.equal(backup.goals.length, 1)
    const { data } = await asha('imports/validate', { ledger: backup })
    const done = await asha('imports/' + data.importId + '/commit', { confirmed: true }, { status: 201 })
    assert.deepEqual(asha.db.goals, backup.goals)
    assert.deepEqual((await asha('assistant/conversations')).data.conversations, [])
    await asha('operations/' + done.meta.operation + '/undo', {})
    assert.equal((await asha('assistant/conversations')).data.conversations.length, 1)
    // Files from before there were goals still work.
    const { goals, hints, ...older } = backup
    const again = await asha('imports/validate', { ledger: older })
    await asha('imports/' + again.data.importId + '/commit', { confirmed: true }, { status: 201 })
    assert.deepEqual([asha.db.goals, asha.db.hints], [[], []])
    // Once the old ledger is cleaned away, so is everything that was said about it.
    await store.ledgers.updateMany({ state: { $ne: 'active' } }, { $set: { expires: new Date(0) } })
    await clean(store)
    const owner = (await store.users.findOne({ email: asha.email }).lean())._id
    for (const name of ['conversations', 'turns', 'proposals', 'dismissals'])
      assert.equal(await store[name].countDocuments({ owner }), 0, name)
  })

  await t.test('nobody can flood it, and others are not held up by somebody who tries', async () => {
    config.questionsPerMinute = 3
    await asha.ask('hi', {}, { status: 429 })
    config.questionsPerMinute = 1000
    await asha.ask('hi')
  })

  assert.deepEqual(blocked, [])
})

test('only the super admin is told what the server still needs', async (t) => {
  const { config, owner, boss, store, close } = await startTest({ answers: {}, env: { GROQ_API_KEY: '' } })
  t.after(close)
  const [control, person] = [createClient(config), createClient(config)]
  await control('auth/sessions', { email: boss.email, password: boss.password }, { status: 201 })
  await person('auth/sessions', { email: owner.email, password: owner.password }, { status: 201 })
  const { ai } = (await control('admin/server')).data
  assert.deepEqual([ai.ready, ai.reason], [false, 'no-key'])
  assert.match(ai.hint, /GROQ_API_KEY/)
  const settings = () => person('assistant/settings', { suggest: true }, { method: 'PATCH' })
  for (const { data } of [await person('assistant'), await settings()])
    assert.deepEqual(data.cloud, { ready: false, reason: 'no-key' })
  // One from before version 3, with money in the same account.
  await person('ledger', {}, { status: 201 })
  await store.users.deleteOne({ email: boss.email })
  await store.users.updateOne({ email: owner.email }, { $set: { role: 'Super admin' } })
  for (const { data } of [await person('assistant'), await settings()])
    assert.match(data.cloud.hint, /GROQ_API_KEY/)
})
