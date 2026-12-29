// The assistant's settings, from the server's environment. They are passed in and checked when they are needed,
// never while a file is loading. Nothing here returns or prints the key.

const models = { primary: 'openai/gpt-oss-120b', background: 'openai/gpt-oss-20b' }

/** What Groq allows for each model on its Free plan. The two are counted apart. No setting can go above it. */
const free = { callsPerMinute: 10, callsPerDay: 100, tokensPerMinute: 8000, tokensPerDay: 200000 }

/** The app may use all of it. What it does by itself has a limit of its own, so that questions always have room. */
const defaults = { ...free, automaticPerDay: 60 }
const names = {
  callsPerMinute: 'AI_CALLS_PER_MINUTE',
  callsPerDay: 'AI_CALLS_PER_DAY',
  tokensPerMinute: 'AI_TOKENS_PER_MINUTE',
  tokensPerDay: 'AI_TOKENS_PER_DAY',
  automaticPerDay: 'AI_AUTOMATIC_PER_DAY',
}

/**
 * How long an answer may take, in milliseconds. After `second` the other model is asked too and the first good
 * answer counts. After `last` nobody waits any longer. A chat answer is there within ten seconds, a small one, such
 * as an icon, within five.
 */
const pace = { answer: { second: 5000, last: 9000 }, small: { second: 2200, last: 4500 } }

function limits(env) {
  const chosen = { ...defaults }
  for (const [key, name] of Object.entries(names)) {
    const value = env[name]?.trim()
    if (/^\d{1,7}$/.test(value || ''))
      chosen[key] = Math.min(Number(value), free[key] ?? 2 * free.callsPerDay)
  }
  return chosen
}

/**
 * Why nothing may be sent to Groq, or an empty text when it may. Having a key is not enough: the owner of
 * the server has to say that the Groq account is on the Free plan and that the key was never shown to anyone.
 */
function blocked(env) {
  const is = (name, value) => env[name]?.trim().toLowerCase() === value
  if (is('AI_ENABLED', 'off')) return 'off'
  if (!env.GROQ_API_KEY?.trim()) return 'no-key'
  if (env.AI_PRIMARY_MODEL?.trim() !== models.primary) return 'model'
  if (env.AI_BACKGROUND_MODEL?.trim() !== models.background) return 'model'
  if (!is('AI_FREE_PLAN_CONFIRMED', 'yes')) return 'free-plan'
  if (!is('AI_KEY_REPLACED', 'yes')) return 'key'
  return ''
}

/** What the owner of the server still has to do. Names of settings are only for them, so the apps do not have this. */
const guide = ' The guide is in Backend/AI-ASSISTANT.md.'
const hints = {
  off: 'It was switched off on the server, with AI_ENABLED or with “npm run ai -- off”.',
  'no-key': 'Add GROQ_API_KEY to the settings of the server and restart it.',
  model: 'AI_PRIMARY_MODEL and AI_BACKGROUND_MODEL have to be the two models named in the guide.',
  'free-plan':
    'Create a new Groq key in an account on the Free plan. In the settings of the server, put it in GROQ_API_KEY and add AI_FREE_PLAN_CONFIRMED=yes and AI_KEY_REPLACED=yes. Then restart it.',
  key: 'Create a new Groq key. In the settings of the server, put it in GROQ_API_KEY and add AI_KEY_REPLACED=yes. Then restart it.',
}
const hintFor = (reason) => (hints[reason] ? hints[reason] + guide : undefined)

module.exports = { models, free, pace, limits, blocked, hintFor }
