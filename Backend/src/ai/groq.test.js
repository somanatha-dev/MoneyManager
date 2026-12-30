const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync, globSync } = require('node:fs')
const path = require('node:path')
const { z } = require('zod')
const { blocked: attempts } = require('./guard')
const { startTest } = require('../db/testStore')
const { createGroq, shapeOf, span, address } = require('./groq')
const { createCache } = require('./cache')
const { check } = require('./cli')
const { fakeGroq, reply, env } = require('./fake')
const { blocked, limits, free, models } = require('./settings')

const task = {
  name: 'test',
  model: 'primary',
  system: 'Answer.',
  answer: z.strictObject({ word: z.string().max(5), kind: z.enum(['a', 'b']) }),
  most: 200,
  longest: 900,
}
const small = { ...task, model: 'background' }
const good = { word: 'yes', kind: 'a' }
const better = { word: 'sure', kind: 'b' }

test('nothing is allowed without the settings that confirm it', () => {
  assert.equal(blocked({}), 'no-key')
  assert.equal(blocked({ GROQ_API_KEY: 'x' }), 'model')
  assert.equal(blocked({ ...env, AI_PRIMARY_MODEL: 'some/other-model' }), 'model')
  assert.equal(blocked({ ...env, AI_FREE_PLAN_CONFIRMED: '' }), 'free-plan')
  assert.equal(blocked({ ...env, AI_KEY_REPLACED: 'no' }), 'key')
  assert.equal(blocked({ ...env, AI_ENABLED: 'off' }), 'off')
  assert.equal(blocked(env), '')
  // The whole Free plan can be used, and never more than that.
  const all = limits({ AI_CALLS_PER_DAY: '5000', AI_CALLS_PER_MINUTE: '2', AI_TOKENS_PER_DAY: 'lots' })
  assert.deepEqual([all.callsPerDay, all.callsPerMinute, all.tokensPerDay], [100, 2, 200000])
  assert.deepEqual(limits({}), { ...free, automaticPerDay: 60 })
})

test('a strict shape says what a value is, and times are read in their own units', () => {
  assert.deepEqual(shapeOf(task.answer), {
    type: 'object',
    properties: { word: { type: 'string' }, kind: { type: 'string', enum: ['a', 'b'] } },
    required: ['word', 'kind'],
    additionalProperties: false,
  })
  assert.deepEqual(['7.66s', '2m59.56s', '1h2m3s', '250ms', '', 'soon'].map(span), [
    7660,
    179560,
    3723000,
    250,
    null,
    null,
  ])
})

test('no test can reach Groq, and only the server and its command can', async () => {
  await assert.rejects(fetch(address, { method: 'POST' }))
  assert.deepEqual(attempts.splice(0), ['api.groq.com'])
  const root = path.join(__dirname, '../..')
  const files = globSync(['server.js', 'src/**/*.{js,mjs}'], { cwd: root }).filter(
    (f) => !f.endsWith('.test.js')
  )
  const having = (pattern) =>
    files
      .filter((f) => pattern.test(readFileSync(path.join(root, f), 'utf8')))
      .map((f) => f.replaceAll('\\', '/'))
  assert.deepEqual(having(/groq\.com/), ['src/ai/groq.js'])
  assert.deepEqual(having(/transport: fetch/).sort(), ['server.js', 'src/ai/cli.js'])
})

test('the connection to Groq', async (t) => {
  const { store, close } = await startTest()
  t.after(close)
  let time = Date.parse('2026-12-27T10:00:00Z')
  // Only the tests about a slow model say how long one may take. A computer that is busy for a moment must not count.
  const patient = { second: 60000, last: 90000 }
  /** A fresh allowance and a fresh Groq that gives this answer. */
  async function begin(answer, settings = {}, times = { answer: patient, small: patient }) {
    await store.aibudget.deleteMany({})
    const groq = fakeGroq({ any: typeof answer === 'function' ? answer : () => answer })
    const notes = []
    const ai = createGroq({
      env: { ...env, ...settings },
      store,
      transport: groq.transport,
      now: () => time,
      times,
      log: (x) => notes.push(x),
    })
    return { ai, groq, notes }
  }

  /** How many requests each model has had, the larger one first. */
  const shared = (groq) =>
    [models.primary, models.background].map((name) => groq.calls.filter(({ model }) => model === name).length)
  const used = async (ai, name = 'primary') => {
    await ai.settled()
    return (await ai.budget.status()).used(models[name])
  }

  await t.test('sends one checked request and counts what it used', async () => {
    const { ai, groq, notes } = await begin(good)
    assert.deepEqual(await ai.ask(task, { question: 'Why?' }), { value: good, model: models.primary })
    const [{ body, headers, model }] = groq.calls
    assert.equal(model, 'openai/gpt-oss-120b')
    assert.equal(groq.calls[0].address, address)
    assert.equal(headers.Authorization, 'Bearer ' + env.GROQ_API_KEY)
    assert.equal(body.response_format.json_schema.strict, true)
    assert.equal(body.max_completion_tokens, 200)
    assert.equal(body.reasoning_effort, 'low')
    assert.ok(!('user' in body) && !('tools' in body) && body.stream === false)
    assert.deepEqual(await used(ai), { calls: 1, tokens: 300 })
    assert.ok(!JSON.stringify(notes).includes('Why?') && !JSON.stringify(notes).includes(env.GROQ_API_KEY))
    await ai.ask(small, {})
    assert.equal(groq.calls[1].model, 'openai/gpt-oss-20b')

    // Groq does not count what it still knew from the last request.
    const known = await begin(
      reply(200, {
        choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(good) } }],
        usage: { total_tokens: 900, prompt_tokens_details: { cached_tokens: 600 } },
      })
    )
    await known.ai.ask(task, {})
    assert.equal((await used(known.ai)).tokens, 300)
  })

  await t.test('nothing is sent when it is switched off, unconfirmed, too long or stopped', async () => {
    for (const [settings, problem] of [
      [{ AI_ENABLED: 'off' }, 'off'],
      [{ GROQ_API_KEY: '' }, 'no-key'],
      [{ AI_FREE_PLAN_CONFIRMED: '' }, 'free-plan'],
      [{ AI_KEY_REPLACED: '' }, 'key'],
    ]) {
      const { ai, groq } = await begin(good, settings)
      assert.deepEqual(await ai.ask(task, {}), { problem })
      assert.deepEqual(await ai.ready(), { ready: false, reason: problem })
      assert.equal(groq.calls.length, 0)
    }
    const { ai, groq } = await begin(good)
    assert.equal((await ai.ask(task, { text: 'x'.repeat(5000) })).problem, 'too-long')
    assert.equal((await ai.ask(task, {}, { signal: AbortSignal.abort() })).problem, 'stopped')
    await ai.budget.power(false)
    assert.equal((await ai.ask(task, {})).problem, 'off')
    assert.equal(groq.calls.length, 0)
    await ai.budget.power(true)
    assert.ok((await ai.ask(task, {})).value)
  })

  await t.test(
    'an answer that does not fit is refused, and asked for once more from the other model',
    async () => {
      const message = (content, more) =>
        reply(200, { choices: [{ finish_reason: 'stop', message: { content }, ...more }] })
      for (const bad of [
        () => ({ word: 'yes', kind: 'c' }),
        () => ({ word: 'much too long', kind: 'a' }),
        () => ({ word: 'yes', kind: 'a', extra: 1 }),
        () => reply(200, 'not json'),
        () => reply(200, '{}'),
        () => message('{"word":'),
        () => message(JSON.stringify(good), { finish_reason: 'length' }),
        () =>
          reply(200, {
            choices: [
              { finish_reason: 'tool_calls', message: { tool_calls: [{ function: { name: 'pay' } }] } },
            ],
          }),
        () => reply(400, { error: { message: 'Failed to generate JSON' } }),
      ]) {
        const { ai, groq } = await begin(bad)
        const answer = await ai.ask(task, {})
        assert.equal(answer.problem, 'invalid')
        assert.equal(answer.value, undefined)
        assert.deepEqual(shared(groq), [1, 1])
        const saved = await begin((_, body) => (body.model === models.primary ? bad() : good))
        assert.deepEqual(await saved.ai.ask(task, {}), { value: good, model: models.background })
      }
    }
  )

  await t.test('a model without room rests for as long as Groq says, and the other one answers', async () => {
    const { ai, groq } = await begin((_, __, n) => (n === 1 ? reply(429, {}, { 'retry-after': '40' }) : good))
    assert.equal((await ai.ask(task, {})).model, models.background)
    await ai.settled()
    // Nothing was used by the refused one, but it was a request.
    assert.deepEqual((await ai.budget.status()).used(models.primary), { calls: 1, tokens: 0 })
    assert.equal((await ai.ask(task, {})).model, models.background)
    assert.deepEqual(shared(groq), [1, 2])
    time += 41000
    assert.equal((await ai.ask(task, {})).model, models.primary)

    // A limit for a minute and one for a day are told apart, because people are told when to come back.
    for (const [refusal, reason, wait] of [
      [() => reply(429, {}, { 'retry-after': '40' }), 'minute', 40000],
      [() => reply(429, 'Rate limit reached on tokens per day (TPD)', { 'retry-after': '50' }), 'day', 50000],
      [() => reply(429, {}, { 'retry-after': '4000' }), 'day', 4000000],
      [
        () =>
          reply(429, {}, { 'x-ratelimit-remaining-requests': '0', 'x-ratelimit-reset-requests': '2h0m0s' }),
        'day',
        7200000,
      ],
    ]) {
      const full = await begin(refusal)
      const { problem, until } = await full.ai.ask(task, {})
      assert.deepEqual([problem, until - time], [reason, wait])
      await full.ai.settled()
      assert.equal((await full.ai.ask(task, {})).problem, reason)
      assert.deepEqual(shared(full.groq), [1, 1])
      // Asking is still possible later, so AI is not shown as switched off.
      assert.equal((await full.ai.ready()).ready, true)
    }
    // If one is over in a minute, nobody is sent away until tomorrow.
    const mixed = await begin((_, { model }) =>
      model === models.primary ? reply(429, 'per day') : reply(429, {}, { 'retry-after': '9' })
    )
    assert.equal((await mixed.ai.ask(task, {})).problem, 'minute')

    const key = await begin(() => reply(401, { error: { message: 'Invalid API Key' } }))
    assert.equal((await key.ai.ask(task, {})).problem, 'auth')
    await key.ai.settled()
    assert.equal((await key.ai.ask(small, {})).problem, 'auth')
    assert.deepEqual(await key.ai.ready(), { ready: false, reason: 'auth' })
    assert.equal(key.groq.calls.length, 1)

    const broken = await begin(() => reply(503, 'down'))
    assert.equal((await broken.ai.ask(task, {})).problem, 'provider')
    await broken.ai.settled()
    assert.equal((await broken.ai.ask(task, {})).problem, 'provider')
    assert.deepEqual(shared(broken.groq), [1, 1])
  })

  await t.test('an answer that cannot be used is asked for again, from the other model only', async () => {
    const { ai, groq } = await begin((_, { model }) => (model === models.primary ? good : better))
    const usable = (value) => value.word === better.word
    assert.deepEqual(await ai.ask(task, {}, { usable }), { value: better, model: models.background })
    assert.deepEqual(shared(groq), [1, 1])
    assert.equal((await ai.ask(task, {}, { usable: () => false })).problem, 'invalid')
    assert.deepEqual(shared(groq), [2, 2])
    await ai.settled()
    // Nothing is wrong with a model because of that.
    assert.deepEqual((await ai.budget.status()).resting, [])
  })

  await t.test('a slow model is overtaken by the other one, and nobody waits past the end', async () => {
    const times = { answer: { second: 700, last: 2000 }, small: { second: 300, last: 900 } }
    const after = (ms, value) => new Promise((resolve) => setTimeout(() => resolve(value), ms))
    const timed = async (work) => {
      const began = performance.now()
      return [await work, performance.now() - began]
    }
    // Quick enough, so the other one is never asked.
    const quick = await begin(() => after(200, good), {}, times)
    assert.equal((await quick.ai.ask(task, {})).model, models.primary)
    assert.deepEqual(shared(quick.groq), [1, 0])

    // Long enough to tell waiting and not waiting apart on a busy computer.
    const patient = { ...times, answer: { second: 1800, last: 5000 } }
    const slow = await begin((_, { model }) => (model === models.primary ? 'wait' : good), {}, patient)
    const [saved, ms] = await timed(slow.ai.ask(task, {}))
    assert.equal(saved.model, models.background)
    assert.ok(ms >= 1790 && ms < 3500, String(ms))
    await slow.ai.settled()
    // It rests, so the next question does not wait for it at all.
    const [next, short] = await timed(slow.ai.ask(task, {}))
    assert.equal(next.model, models.background)
    assert.ok(short < 1500, String(short))
    assert.deepEqual(shared(slow.groq), [1, 2])

    // Also when the time went by before it was even asked, because the database took long.
    const late = await begin((_, { model }) => (model === models.primary ? 'wait' : good), {}, times)
    const { reserve } = late.ai.budget
    late.ai.budget.reserve = async (what) => {
      if (what.model === models.primary) await after(400)
      return reserve(what)
    }
    assert.equal((await late.ai.ask(task, {})).model, models.background)
    await late.ai.settled()
    assert.deepEqual(
      (await late.ai.budget.status()).resting.map((x) => x.model),
      [models.primary]
    )

    // The first one can still win, and the one that was only called to help does not have to rest.
    const close = await begin(
      (_, { model }) => (model === models.primary ? after(1100, good) : 'wait'),
      {},
      times
    )
    assert.equal((await close.ai.ask(task, {})).model, models.primary)
    await close.ai.settled()
    assert.deepEqual((await close.ai.budget.status()).resting, [])

    const silent = await begin(() => 'wait', {}, times)
    const [none, end] = await timed(silent.ai.ask({ ...small, pace: 'small' }, {}))
    assert.equal(none.problem, 'timeout')
    assert.ok(end < 1300, String(end))
    assert.deepEqual(shared(silent.groq), [1, 1])
  })

  await t.test('a lost connection and a stopped question still count', async () => {
    const lost = await begin(() => Promise.reject(new TypeError('fetch failed')))
    assert.equal((await lost.ai.ask(task, {})).problem, 'network')
    assert.ok((await used(lost.ai)).tokens > 200)
    const { ai, groq } = await begin(() => 'wait')
    const stop = new AbortController()
    setTimeout(() => stop.abort(), 100)
    assert.equal((await ai.ask(task, {}, { signal: stop.signal })).problem, 'stopped')
    assert.equal((await used(ai)).calls, 1)
    assert.deepEqual(shared(groq), [1, 0])
  })

  await t.test('headers that belong to a paid plan stop everything', async () => {
    const paid = await begin(() =>
      reply(
        200,
        { choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(good) } }] },
        { 'x-ratelimit-limit-tokens': '250000' }
      )
    )
    await paid.ai.ask(task, {})
    await paid.ai.settled()
    assert.equal((await paid.ai.ask(small, {})).problem, 'plan')
    assert.equal(paid.groq.calls.length, 1)
  })

  await t.test('both models together give what the Free plan has, for a minute and for a day', async () => {
    const { ai, groq } = await begin(good)
    // Ten for each model. Nobody has a limit of their own.
    for (let i = 0; i < 20; i++) assert.ok((await ai.ask(task, {})).value, String(i))
    assert.deepEqual(shared(groq), [10, 10])
    const full = await ai.ask(task, {})
    assert.deepEqual([full.problem, full.until - time], ['minute', 60000])
    for (let i = 20; i < 200; i++) {
      if (i % 20 === 0) time += 61000
      assert.ok((await ai.ask(task, {})).value, String(i))
    }
    time += 61000
    assert.equal((await ai.ask(task, {})).problem, 'day')
    assert.equal((await ai.ask(small, {})).problem, 'day')
    assert.deepEqual(shared(groq), [100, 100])
    // A new process with the same database has no new allowance.
    await ai.settled()
    const other = createGroq({ env, store, transport: groq.transport, now: () => time })
    assert.equal((await other.ask(task, {})).problem, 'day')
    time += 86400000
    assert.equal((await other.ask(task, {})).model, models.primary)
  })

  await t.test('tokens are counted too', async () => {
    const large = reply(200, {
      choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(good) } }],
      usage: { total_tokens: 7700 },
    })
    const { ai, groq } = await begin(() => large.clone())
    for (const model of [models.primary, models.background]) {
      assert.equal((await ai.ask(task, {})).model, model)
      await ai.settled()
    }
    assert.equal((await ai.ask(task, {})).problem, 'minute')
    assert.deepEqual(shared(groq), [1, 1])
  })

  await t.test('what the app asks by itself leaves half of each model for people', async () => {
    const { ai, groq } = await begin(good, { AI_AUTOMATIC_PER_DAY: '200' })
    let own = 0
    while ((await ai.ask(small, {}, { automatic: true })).value) {
      own += 1
      if (own % 10 === 0) time += 61000
    }
    assert.equal(own, 100)
    assert.deepEqual(shared(groq), [50, 50])
    assert.equal((await ai.ask(small, {}, { automatic: true })).problem, 'automatic')
    assert.ok((await ai.ask(small, {})).value)

    const few = await begin(good, { AI_AUTOMATIC_PER_DAY: '2' })
    for (let i = 0; i < 2; i++) assert.ok((await few.ai.ask(small, {}, { automatic: true })).value)
    assert.equal((await few.ai.ask(small, {}, { automatic: true })).problem, 'automatic')
    assert.ok((await few.ai.ask(small, {})).value)
  })

  await t.test('many questions at once cannot take more than there is', async () => {
    let free
    const held = new Promise((resolve) => (free = resolve))
    const { ai, groq } = await begin(() => held, { AI_CALLS_PER_MINUTE: '2' })
    const all = Array.from({ length: 6 }, () => ai.ask(task, {}))
    setTimeout(() => free(good), 600)
    const answers = await Promise.all(all)
    assert.deepEqual(shared(groq), [2, 2])
    assert.equal(answers.filter(({ value }) => value).length, 4)
    assert.ok(answers.every(({ value, problem }) => value || problem === 'minute'))
  })

  await t.test('what Groq says is left is respected in its own unit', async () => {
    const left = (requests, tokens) =>
      reply(
        200,
        { choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(good) } }] },
        {
          'x-ratelimit-remaining-requests': requests,
          'x-ratelimit-reset-requests': '3h0m0s',
          'x-ratelimit-remaining-tokens': tokens,
          'x-ratelimit-reset-tokens': '7.66s',
        }
      )
    for (const [requests, tokens, reason, wait] of [
      ['0', '7000', 'day', 10800000],
      ['50', '100', 'minute', 7660],
    ]) {
      const { ai } = await begin(() => left(requests, tokens))
      for (const model of [models.primary, models.background]) {
        assert.equal((await ai.ask(task, {})).model, model)
        await ai.settled()
      }
      const next = await ai.ask(task, {})
      assert.deepEqual([next.problem, next.until - time], [reason, wait])
    }
  })

  await t.test('the live check asks each model once and says how long it took', async () => {
    const answers = (input) =>
      input.facts ? { sentence: 'Dining did.', fact: 'dining' } : { category: 'Transport' }
    const said = []
    const { ai, groq } = await begin(answers)
    await check(ai, (x) => said.push(x))
    assert.deepEqual(shared(groq), [1, 1])
    assert.ok(
      groq.calls.every(
        ({ body }) => body.max_completion_tokens <= 256 && JSON.stringify(body).length / 3 < 500
      )
    )
    assert.match(said.join(' '), /120b: answered in \d\.\d seconds\. openai\/gpt-oss-20b: answered in/)
    const unconfirmed = await begin(good, { AI_KEY_REPLACED: '' })
    await check(unconfirmed.ai, (x) => said.push(x))
    assert.match(said.at(-1), /^Nothing was sent\./)
    assert.equal(unconfirmed.groq.calls.length, 0)
  })
})

test('the cache keeps good answers and shares a question that is on its way', async () => {
  let time = 0
  let asked = 0
  const once = createCache({ most: 2, life: 100, now: () => time })
  const ask = async () => ({ value: ++asked })
  const [a, b] = await Promise.all([once(['ledger', 1], ask), once(['ledger', 1], ask)])
  assert.deepEqual([a.value, b.value, asked], [1, 1, 1])
  assert.equal((await once(['ledger', 1], ask)).cached, true)
  assert.equal((await once(['ledger', 2], ask)).value, 2)
  assert.equal((await once(['ledger', 3], ask)).value, 3)
  assert.equal((await once(['ledger', 1], ask)).value, 4)
  time = 101
  assert.equal((await once(['ledger', 1], ask)).value, 5)
  await once(['x'], async () => ({ problem: 'network' }))
  assert.equal((await once(['x'], ask)).value, 6)
})
