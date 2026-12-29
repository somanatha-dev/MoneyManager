// Run with: npm run ai -- status | off | on | check
const path = require('node:path')
const { z } = require('zod')
const { connect } = require('../db')
const { address } = require('../db/address')
const { createGroq } = require('./groq')
const { models } = require('./settings')

const why = {
  off: 'Switched off with AI_ENABLED=off.',
  'no-key': 'GROQ_API_KEY is empty.',
  model: 'AI_PRIMARY_MODEL or AI_BACKGROUND_MODEL is not one of the two allowed models.',
  'free-plan':
    'AI_FREE_PLAN_CONFIRMED=yes is missing. Set it once you have seen that your Groq account is Free.',
  key: 'AI_KEY_REPLACED=yes is missing. Set it once the key is a new one that nobody has seen.',
}

// Two made-up questions, one for each model. Nothing in them is about a real person.
const checks = [
  {
    model: 'primary',
    task: {
      name: 'check_chat',
      system: 'Answer in one short sentence with one fact id from the list. Do not write numbers.',
      answer: z.strictObject({ sentence: z.string().max(300), fact: z.enum(['dining', 'transport']) }),
      most: 256,
      longest: 500,
    },
    input: {
      question: 'What rose the most this month?',
      facts: [
        { id: 'dining', change: 'up', share: 'most of the rise' },
        { id: 'transport', change: 'down', share: 'a little' },
      ],
    },
  },
  {
    model: 'background',
    task: {
      name: 'check_small',
      system: 'Choose the category that fits the description best.',
      answer: z.strictObject({ category: z.enum(['Groceries', 'Transport', 'Health']) }),
      most: 256,
      longest: 500,
    },
    input: { description: 'bus ticket to the office' },
  },
]

async function main([command = 'status'], print = console.log) {
  require('dotenv').config({ path: path.join(__dirname, '../../.env'), quiet: true })
  const store = await connect(address(), { pool: 2 })
  try {
    const ai = createGroq({ env: process.env, store, transport: fetch })
    if (command === 'on' || command === 'off') {
      await ai.budget.power(command === 'on')
      return print(command === 'on' ? 'The switch is on.' : 'Nothing is sent to Groq any more.')
    }
    if (command === 'check') return await check(ai, print)
    if (command !== 'status') return print('Use status, off, on or check.')
    const { off, used, automatic, resting, limits } = await ai.budget.status()
    print(ai.reason ? 'Not connected. ' + why[ai.reason] : off ? 'Switched off with "off".' : 'Ready.')
    print('Last 24 hours:')
    for (const model of Object.values(models)) {
      const { calls, tokens } = used(model)
      print(
        `  ${model}: ${calls} of ${limits.callsPerDay} requests, ${tokens} of ${limits.tokensPerDay} tokens`
      )
    }
    print(`  Asked by the app itself: ${automatic} of ${limits.automaticPerDay}`)
    for (const { model, until, reason } of resting)
      print(`Resting until ${until.toISOString()}: ${model}, ${reason}.`)
  } finally {
    await store.db.close()
  }
}

/** One tiny question for each model. It says whether an answer came, and how long that took. */
async function check(ai, print) {
  if (ai.reason) return print('Nothing was sent. ' + why[ai.reason])
  for (const { model, task, input } of checks) {
    const began = performance.now()
    const { value, problem } = await ai.probe(model, task, input)
    const seconds = ((performance.now() - began) / 1000).toFixed(1)
    print(`${models[model]}: ${value ? `answered in ${seconds} seconds` : `no answer (${problem})`}.`)
  }
  await ai.settled()
}

if (require.main === module)
  main(process.argv.slice(2)).catch((error) => {
    console.error('This did not work.', error.public ? error.message : error.name, error.code || '')
    process.exitCode = 1
  })
module.exports = { check }
