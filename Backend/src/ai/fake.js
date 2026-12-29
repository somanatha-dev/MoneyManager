// Plays Groq in tests. It answers from a list and never opens a connection.
const { models } = require('./settings')

/** Settings as they would be on a server whose owner has confirmed everything. The key is not a real one. */
const env = {
  GROQ_API_KEY: 'not-a-real-key',
  AI_PRIMARY_MODEL: models.primary,
  AI_BACKGROUND_MODEL: models.background,
  AI_FREE_PLAN_CONFIRMED: 'yes',
  AI_KEY_REPLACED: 'yes',
}
const wait = (signal) =>
  new Promise((resolve, reject) => {
    const stop = () => reject(signal.reason)
    if (signal.aborted) stop()
    else signal.addEventListener('abort', stop, { once: true })
  })

/**
 * `answers` has one function for each task: it gets what was sent and gives the value to answer with, or
 * `reply(status, body, headers)`, or 'wait' for an answer that never comes. `calls` has everything that was sent.
 */
function fakeGroq(answers = {}) {
  const calls = []
  async function transport(address, init) {
    const body = JSON.parse(init.body)
    const task = body.response_format.json_schema.name
    const input = JSON.parse(body.messages[1].content)
    calls.push({ address, task, model: body.model, input, body, headers: init.headers })
    const value = await (answers[task] ?? answers.any)?.(input, body, calls.length)
    if (value === 'wait') return wait(init.signal)
    if (value instanceof Response) return value
    if (value === undefined) return reply(500, { error: { message: 'No answer prepared.' } })
    return reply(200, {
      choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: JSON.stringify(value) } }],
      usage: { prompt_tokens: 200, completion_tokens: 100, total_tokens: 300 },
    })
  }
  return { transport, calls, answers }
}
const reply = (status, body, headers = {}) =>
  new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers })

module.exports = { fakeGroq, reply, env }
