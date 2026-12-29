// The only place that talks to Groq. A question goes to the model that suits it. If that one has no room, fails or is
// slow, the other one is asked, once. No model is ever asked the same thing twice.
const { z } = require('zod')
const { models, free, pace, limits, blocked } = require('./settings')
const { createBudget } = require('./budget')

const address = 'https://api.groq.com/openai/v1/chat/completions'
const longest = 65536
const minute = 60000

/** Groq's strict answers know the shape of a value, not its limits. Those are checked here afterwards. */
const known = ['type', 'properties', 'required', 'additionalProperties', 'items', 'enum', 'anyOf']
function shapeOf(schema) {
  const plain = (node) => {
    if (Array.isArray(node)) return node.map(plain)
    if (!node || typeof node !== 'object') return node
    if ('const' in node) return { type: typeof node.const, enum: [node.const] }
    const kept = {}
    for (const key of known) {
      if (!(key in node)) continue
      kept[key] =
        key === 'properties'
          ? Object.fromEntries(Object.entries(node.properties).map(([name, value]) => [name, plain(value)]))
          : key === 'enum' || key === 'required'
            ? node[key]
            : plain(node[key])
    }
    return kept
  }
  return plain(z.toJSONSchema(schema))
}

/** On the safe side: a real request has 3.9 characters for each token, and Indian scripts have about one. */
const tokensIn = (text) => {
  const other = text.match(/[^\x00-\x7f]/g)?.length || 0
  return Math.ceil((text.length - other) / 3.5 + other)
}

/** "7.66s", "2m59.56s" or "1h2m3s" as milliseconds. */
function span(text) {
  const found = /^(?:(\d+)h)?(?:(\d+)m(?!s))?(?:([\d.]+)s)?(?:([\d.]+)ms)?$/.exec(text || '')
  if (!text || !found) return null
  const [, h = 0, m = 0, s = 0, ms = 0] = found
  return Math.ceil(h * 3600000 + m * minute + s * 1000 + Number(ms))
}
const count = (text) => (/^\d{1,9}$/.test(text || '') ? Number(text) : undefined)

/** What to tell someone when both models gave no answer: the reason that is over first. */
const soonest = ['stopped', 'minute', 'busy', 'timeout', 'network', 'provider', 'invalid', 'automatic', 'day']
const rank = ({ problem }) => soonest.indexOf(problem) + 1 || soonest.length + 1
/** Nothing that another model could do better. */
const final = new Set(['stopped', 'too-long', 'off', 'auth', 'plan'])

/** `now` and `times` are for tests, which cannot wait for a day or for ten seconds. */
function createGroq({ env, store, transport, now = Date.now, times = pace, log = () => {} }) {
  const reason = blocked(env)
  const budget = createBudget(store, limits(env), now)

  /** What the headers say is left. Requests are counted for a day, and tokens for a minute. */
  function leftOver(headers) {
    const at = (name) => {
      const wait = span(headers.get(name))
      return wait == null ? undefined : new Date(now() + wait)
    }
    return {
      requests: count(headers.get('x-ratelimit-remaining-requests')),
      requestsReset: at('x-ratelimit-reset-requests'),
      tokens: count(headers.get('x-ratelimit-remaining-tokens')),
      tokensReset: at('x-ratelimit-reset-tokens'),
    }
  }
  /** How long a model has to rest after a refusal, and why. */
  function restAfter(status, headers, text) {
    const until = (wait) => new Date(now() + wait)
    if (status === 401 || status === 403) return { model: 'all', until: until(60 * minute), reason: 'auth' }
    if (status === 429) {
      const none = headers.get('x-ratelimit-remaining-requests') === '0'
      const said =
        Number(headers.get('retry-after')) * 1000 ||
        span(headers.get(none ? 'x-ratelimit-reset-requests' : 'x-ratelimit-reset-tokens'))
      const daily = none || said > 5 * minute || /per day|\b[RT]PD\b/i.test(text)
      const wait = Math.min(said || (daily ? 60 * minute : minute), 1440 * minute)
      return { until: until(wait), reason: daily ? 'day' : 'minute' }
    }
    if (status === 404) return { until: until(60 * minute), reason: 'model' }
    return { until: until(minute / 2), reason: 'provider' }
  }

  /** What is still going on after an answer was given, such as writing down what it used. */
  const open = new Set()
  function track(work) {
    const done = () => open.delete(work)
    open.add(work)
    work.then(done, done)
    return work
  }

  /**
   * Asks one model once. `end` is when nobody waits any longer, `lost` says that the other one was faster, and
   * `second` is how long a model may take before it counts as slow.
   */
  async function attempt(model, task, input, { automatic, signal, usable, lost, second, end }) {
    const body = JSON.stringify({
      model,
      messages: [
        // What never changes comes first. Groq remembers it, and does not count it again.
        { role: 'system', content: task.system },
        { role: 'user', content: JSON.stringify(input) },
      ],
      response_format: {
        type: 'json_schema',
        json_schema: { name: task.name, strict: true, schema: shapeOf(task.answer) },
      },
      reasoning_effort: task.effort || 'low',
      include_reasoning: false,
      max_completion_tokens: task.most,
      temperature: 0.2,
      service_tier: 'on_demand',
      stream: false,
    })
    const size = tokensIn(body)
    if (size > task.longest) return { problem: 'too-long' }
    if (signal?.aborted) return { problem: 'stopped' }
    const room = await budget.reserve({ model, tokens: size + task.most, automatic })
    if (!room.id) return { problem: room.refused, until: room.until }

    const began = performance.now()
    const lasted = () => Math.round(performance.now() - began)
    const outcome = {}
    let problem = ''
    let value
    let status
    try {
      const response = await transport(address, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + env.GROQ_API_KEY.trim() },
        body,
        redirect: 'error',
        signal: AbortSignal.any([
          AbortSignal.timeout(Math.max(1, Math.round(end - began))),
          ...[signal, lost].filter(Boolean),
        ]),
      })
      status = response.status
      outcome.left = leftOver(response.headers)
      // The Free plan never offers this much. If Groq does, this account may be a paid one.
      if (count(response.headers.get('x-ratelimit-limit-tokens')) > free.tokensPerMinute)
        outcome.rest = { model: 'all', until: new Date(now() + 30 * 1440 * minute), reason: 'plan' }
      const text = await response.text()
      if (!response.ok) {
        // These mean that this one question or answer could not be used. Everything else needs a rest.
        const unusable = [400, 413, 422].includes(status)
        // A limit refuses before anything was read or written, so the room that was taken is free again.
        if (status === 429) outcome.tokens = 0
        if (!unusable) outcome.rest ??= restAfter(status, response.headers, text)
        problem = unusable ? 'invalid' : outcome.rest.reason
      } else if (text.length > longest) problem = 'invalid'
      else {
        const { usage, choices } = JSON.parse(text)
        const total = usage?.total_tokens - (usage?.prompt_tokens_details?.cached_tokens || 0)
        if (Number.isSafeInteger(total) && total > 0) outcome.tokens = total
        const [choice] = choices || []
        const checked =
          choice?.finish_reason === 'stop' && !choice.message?.tool_calls
            ? task.answer.safeParse(JSON.parse(choice.message.content))
            : {}
        if (checked.success && (!usable || usable(checked.data))) value = checked.data
        else problem = 'invalid'
      }
    } catch (error) {
      problem = signal?.aborted
        ? 'stopped'
        : lost.aborted || error.name === 'TimeoutError'
          ? 'timeout'
          : error instanceof SyntaxError
            ? 'invalid'
            : 'network'
      // A slow model rests, so the next question goes straight to the other one.
      const overtaken = lost.aborted && lasted() < second
      if (problem === 'network' || (problem === 'timeout' && !overtaken))
        outcome.rest = { until: new Date(now() + minute / 2), reason: 'provider' }
    }
    log({ task: task.name, model, status, tokens: outcome.tokens, ms: lasted(), problem })
    // Nobody has to wait for this.
    track(budget.settle(room.id, outcome).catch((error) => log({ task: 'budget', problem: error.name })))
    return problem ? { problem, until: outcome.rest?.until } : { value, model }
  }

  /**
   * Asks for one answer of a fixed shape. Gives `{ value }`, or `{ problem }` with a word for what went wrong.
   * `task` is one of the app's own. Nothing in it comes from a phone or a browser. `usable` looks at an answer, and
   * the other model is asked when nothing can be done with it.
   */
  async function ask(task, input, { automatic = false, signal, usable } = {}) {
    if (reason) return { problem: reason }
    const { second, last } = times[task.pace || 'answer']
    const race = new AbortController()
    const how = { automatic, signal, usable, lost: race.signal, second, end: performance.now() + last }
    const [first, other] =
      task.model === 'primary' ? [models.primary, models.background] : [models.background, models.primary]
    // The other one is only called when this one is slow. So if this one loses, it was slow, whatever the clock says.
    const one = track(attempt(first, task, input, { ...how, second: 0 }))
    let timer
    const slow = new Promise((resolve) => (timer = setTimeout(resolve, second)))
    const early = await Promise.race([one, slow])
    clearTimeout(timer)
    if (early?.value || final.has(early?.problem)) return early
    const two = track(attempt(other, task, input, how))
    const good = (answer) => (answer.value ? answer : Promise.reject(answer))
    try {
      return await Promise.any([one.then(good), two.then(good)])
    } catch {
      const [a, b] = await Promise.all([one, two])
      return rank(a) <= rank(b) ? a : b
    } finally {
      race.abort()
    }
  }

  return {
    ask,
    budget,
    reason,
    /** Asks one model only, to see whether it answers. */
    async probe(name, task, input) {
      if (reason) return { problem: reason }
      const { last } = times.answer
      const lost = new AbortController().signal
      return attempt(models[name], task, input, { lost, second: last, end: performance.now() + last })
    },
    /** Waits until everything that was used is written down. */
    async settled() {
      while (open.size) await Promise.allSettled(open)
    },
    /** Whether a question could be sent now. It never contacts Groq to find out. */
    async ready() {
      if (reason) return { ready: false, reason }
      const { off, resting } = await budget.status()
      const rest = resting.find((x) => x.model === 'all')
      if (off || rest) return { ready: false, reason: off ? 'off' : rest.reason }
      return { ready: true, reason: '' }
    },
  }
}

/** Stands in when the server was started without a connection, as in every test and preview. */
const offline = {
  reason: 'off',
  ask: async () => ({ problem: 'off' }),
  ready: async () => ({ ready: false, reason: 'off' }),
}

module.exports = { createGroq, offline, shapeOf, span, tokensIn, address }
