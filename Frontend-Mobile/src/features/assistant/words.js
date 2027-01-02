// What the assistant says about itself, what a chat is about, and questions to start with.
// The phone app uses an exact copy of this file.
import { fullDate, unpaid } from '../../domain/bills.js'
import { plain } from '../../domain/evidence.js'
import { nameSpan } from '../../domain/language.js'
import { levels, money } from '../../domain/model.js'
import { observe } from '../../domain/observe.js'
import { leftText, whyOff } from '../../domain/rules.js'

const notSetUp = 'AI is not set up on this server yet. Everything here works without it.'
const away = 'AI cannot be reached right now. Everything here works without it.'
const minute = 'The AI limit for this minute is reached. Try again in a minute.'
const reasons = {
  ...{ off: notSetUp, 'no-key': notSetUp, model: notSetUp, 'free-plan': notSetUp, key: notSetUp },
  auth: 'AI is paused because its connection needs attention. Everything here works without it.',
  plan: 'AI is paused to make sure it stays free. Everything here works without it.',
  ...{ minute, busy: minute, day: 'Today’s AI limit is reached. Try again tomorrow.' },
  // The super admin switched it off, or this account has used up what it has for a day.
  switched: 'AI is switched off for now. Everything here works without it.',
  person: 'You have had all your AI suggestions for today. There are new ones tomorrow.',
  automatic: 'AI keeps the rest of today’s free limit for what you ask yourself.',
  ...{ provider: away, network: away, timeout: 'AI took too long this time. Try again.' },
}
/** Why AI cannot be used at the moment, for the settings and for someone who asked for it. */
export const whyNot = (reason) => reasons[reason] || away

/**
 * Whether AI answers: 'on', 'offer' when the person can switch it on, 'missing' when the server cannot use it, or
 * 'switched' when the super admin switched it off.
 */
export function aiState(info) {
  if (!info) return ''
  const { cloud, settings } = info
  if (!cloud.ready) return cloud.reason === 'switched' ? 'switched' : 'missing'
  return settings.on && settings.cloud ? 'on' : 'offer'
}
const aiStates = { on: 'AI on', offer: 'AI off', missing: 'Without AI', switched: 'AI is off for now' }
/** Beside the chat. It only counts when there are few left. */
export function aiLabel(info) {
  const left = info?.left?.answers.left
  if (aiState(info) !== 'on' || !(left <= 2)) return aiStates[aiState(info)]
  return left ? `${left} AI ${left === 1 ? 'answer' : 'answers'} left` : 'AI again tomorrow'
}
/** In the settings, or nothing where AI does not answer. */
export const aiLeft = (info) => (aiState(info) === 'on' && info.left ? leftText('answers', info.left.answers) : '')
/** The first lines of an empty chat. */
export const ledes = {
  on: 'Ask anything about your money, in your own words. AI answers open questions, with figures worked out from your entries.',
  offer: 'I answer the usual questions from your own entries. With AI you can ask anything, in your own words.',
  missing:
    'I answer the usual questions from your own entries. Open questions need AI, and this server cannot use it yet.',
}
/** Why AI is off for a while, if that is the reason. */
export const switchedOff = (info) => (aiState(info) === 'switched' ? whyOff('ai', info.cloud) : '')

/** What to say below an answer that was meant to be explained by AI. Usually nothing: the answer is complete. */
export function noticeOf(reason) {
  if (reason === 'rules')
    return 'This comes from fixed rules, so it may miss the point of your question. AI can read questions like this.'
  if (reason === 'invalid') return 'The AI’s explanation did not match your entries, so it is not shown.'
  if (reason === 'changed') return 'Your entries changed in the meantime, so nothing was added.'
  if (reasons[reason] === notSetUp || !reasons[reason]) return ''
  return reasons[reason].replace(' Everything here works without it.', '') + ' The figures do not need it.'
}
/** Why there are no insights. */
export const insightProblem = (reason) =>
  ({
    few: 'There are too few entries in this period to say anything useful.',
    invalid: 'What AI said did not match your entries, so it is not shown.',
  })[reason] || whyNot(reason)

const limits = { over: 'Over', atLeast: 'At least', under: 'Under', atMost: 'At most' }
/** What a chat is about, one piece at a time. Each can be taken away without starting again. */
export function chipsOf(scope, db, today) {
  const chips = []
  const add = (label, ...drop) => chips.push({ label, drop })
  if (scope.label || scope.ids) add(scope.label || 'Chosen entries', 'label', 'ids', 'types', 'point')
  if (scope.from) add(scope.period || nameSpan(scope.from, scope.to, today), 'from', 'to', 'unit', 'period', 'point')
  if (scope.cats?.length) {
    const names = scope.cats.map((id) => db.cats.find((cat) => cat.id === id)?.name).filter(Boolean)
    add(scope.name || names.join(', ') || 'Categories', 'cats', 'name')
  }
  if (scope.level != null) add(levels[scope.level], 'level')
  if (scope.fixed != null) add(scope.fixed ? 'Bills' : 'Everyday', 'fixed')
  if (scope.text) add(`“${scope.text}”`, 'text')
  for (const [key, name] of Object.entries(limits)) if (scope[key] != null) add(name + ' ' + money(scope[key]), key)
  return chips
}
export const without = (scope, drop) => Object.fromEntries(Object.entries(scope).filter(([key]) => !drop.includes(key)))

/** An answer as plain text, to copy it. */
export function copyOf({ text, points = [], metrics = [], groups, bars, bills = [], source }) {
  const amount = (value) => (value == null ? 'not known' : money(value))
  return [
    plain(text),
    ...points.map((point) => (point.possible ? 'Possible reason: ' : '') + plain(point.text)),
    ...metrics.map(
      ({ name, value, shown, how }) => `${name}: ${how ? plain(how) + ' = ' : ''}${shown ?? amount(value)}`
    ),
    ...(groups?.list || []).map(({ name, diff }) => `${name}: ${diff > 0 ? '+' : ''}${money(diff)}`),
    ...(bars?.list || []).map(({ name, value }) => `${name}: ${money(value)}`),
    ...bills.map(({ name, due, amount: cost }) => `${name}, ${fullDate(due)}: ${amount(cost)}`),
    plain(source),
  ]
    .filter(Boolean)
    .join('\n')
}

const more = [
  'Why did my spending change?',
  'Where did most of my money go?',
  'Compare this month with last month',
  'What regular payments do I have?',
  'What changed since my last review?',
  'Give me a monthly review',
  'What if my rent rises by ₹2,000?',
  'Save ₹80,000 for a laptop at ₹5,000 monthly',
]
/** Questions that fit what is recorded. The first ones are about whatever stands out now. */
export function questionsFor(db, today, ai = false) {
  if (!db.rows.length)
    return {
      first: ['120 lunch today', 'Wi-Fi 799 monthly on the 29th', 'I earn 40,000 a month and pay 9,500 rent'],
      more: ['How do I add a bill?', 'What can you do?'],
    }
  const seen = observe(db, today, { repeats: false }).find(({ question }) => question)
  const goals = (db.goals || []).some((goal) => !goal.done)
  // Open questions only where somebody can answer them.
  if (ai) {
    const open = [seen?.question || 'What stands out in my money this month?', 'Where could I save money?']
    const third = goals ? 'How can I reach my goals sooner?' : 'Which habits cost me the most?'
    return {
      first: [...open, third],
      more: ['How much did I spend this month?', 'What is due before payday?', ...more],
    }
  }
  const first = [
    seen?.question || 'How much did I spend this month?',
    unpaid(db, today).length ? 'What is due before payday?' : 'What are my largest expenses this month?',
    goals ? 'How are my goals doing?' : 'Can I spend ₹5,000 before payday?',
  ]
  return { first, more: more.filter((question) => !first.includes(question)) }
}

export const proposalNames = {
  entries: ['Review entries', 'Check these entries'],
  bills: ['Review bills', 'Check these bills'],
  goal: ['Review savings goal', 'Savings goal'],
  budget: ['Review limit', 'Next month’s limit'],
  setup: ['Review starting plan', 'Your starting plan'],
  hint: ['Review suggestion', 'Remember this'],
}
export const proposalStates = {
  done: 'Saved',
  cancelled: 'Not saved',
  expired: 'This has expired. Ask again to prepare it with today’s entries.',
}
