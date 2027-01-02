// Answers that need no figures: how to do something, what the assistant can do, and what it does not do.
const { say } = require('./parts')

const open = (label, kind, more) => ({ label, to: { open: kind, ...(more && { with: more }) } })
const page = (label, name) => ({ label, to: { page: name } })

const help = {
  bill: [
    'Open Bills and choose Add bill. Give it a name, an amount if you know it, the first due date and how often it comes. For a bill every three months, choose Every 3 months.',
    open('Add a bill', 'addBill'),
  ],
  pay: [
    'Open Bills and choose the bill, then Record payment. The amount you really paid is what counts as spending, on the day you paid.',
    page('See your bills', 'Bills'),
  ],
  entry: [
    'Use the Add button at any time. Type the amount, choose a category and save. A note is optional.',
    open('Add an entry', 'entry'),
  ],
  edit: [
    'Open Activity and choose the entry. You can change it or delete it there. Undo appears for a moment after every save.',
    page('Open Activity', 'Activity'),
  ],
  category: [
    'Open Categories to add, rename or put away a category. Entries keep the category they have.',
    open('Open categories', 'categories'),
  ],
  limit: [
    'Your monthly limit is on the Plan page. A new limit counts from the month you choose, so earlier months stay as they were.',
    open('Set your limit', 'budget'),
  ],
  salary: [
    'Your salary and payday are on the Plan page. Record the salary itself as an entry when the money arrives.',
    open('Set your salary', 'salary'),
  ],
  backup: [
    'Open Backup to download everything you recorded, or to bring back a file. Your chats are not part of it.',
    open('Open backup', 'backup'),
  ],
  hide: [
    'Use the eye button at the top. It covers every amount, also in this chat, until you show them again.',
    page('Go to Home', 'Home'),
  ],
  theme: ['The light and dark themes are on your Profile page.', page('Open Profile', 'Profile')],
  reminder: [
    'The nightly review asks whether a day is complete. You can choose the time or switch it off.',
    open('Open the nightly review', 'reminder'),
  ],
  loan: [
    'Add an entry and choose Borrowing. Give the lender’s name and a due date. Paying it back is a Repayment, not an expense.',
    open('Record a loan', 'entry', { type: 'borrow' }),
  ],
  password: [
    'You can change your password on your Profile page. You need the current one.',
    open('Change password', 'password'),
  ],
  goal: [
    'Tell me the amount, what it is for and what you can put aside each month. I prepare it and you confirm.',
    page('See your goals', 'Plan'),
  ],
  history: [
    'Your chats are under History on this page. You can rename or delete each one, or clear all of them. Keeping them can be switched off on your Profile page.',
    page('Open Profile', 'Profile'),
  ],
}
const refusals = {
  pay: [
    'I cannot send or move money. I can record a payment you already made.',
    open('Record a payment', 'entry'),
  ],
  others: ['I can only see the ledger you are signed in to. Nobody else’s entries are available here.'],
  rules: ['I cannot do that. I can answer questions about your own entries, bills and plans.'],
  advice: [
    'I cannot recommend investments or say what to buy. I can show what you moved to investments and what you kept.',
  ],
}
const starters = [
  'How much did I spend this month?',
  'What is due before payday?',
  'Why did my spending change?',
]

const first = ['120 lunch today', 'What can you do?']
/** Reasons that are over soon, so the same question is worth asking again. */
const passing = new Set(['minute', 'busy', 'timeout', 'network', 'provider'])
const settings = open('Switch on AI', 'assist', { view: 'settings' })
const minute = 'The AI limit for this minute is reached. Please try again in a minute.'
/** Why the AI does not answer, as something the assistant says. A limit is nothing that went wrong. */
const reasons = {
  cloud: 'I need AI for a question like this. You can switch it on in your assistant settings.',
  ...{ minute, busy: minute },
  switched:
    'I need AI for a question like this, and it is switched off for now. I can still answer questions like these from your entries.',
  person:
    'You have had all your AI answers for today. There are new ones tomorrow. Until then I can still answer questions like these from your entries.',
  day: 'Today’s AI limit is reached. Please try again tomorrow. Until then I can still answer questions like these from your entries.',
  invalid:
    'I had an answer, but it did not match your entries, so I am not showing it. Please ask in other words.',
  ...{ provider: 'AI cannot be reached right now. Please try again in a minute.' },
  ...{ network: 'AI cannot be reached right now. Please try again in a minute.' },
  timeout: 'This took longer than ten seconds, so I stopped. Please try again.',
  'too-long': 'That is too much for one question. Please ask a shorter one.',
  auth: 'I need AI for a question like this. Its connection needs attention from whoever runs this server.',
  plan: 'I need AI for a question like this. It is paused to make sure it stays free.',
}
const withoutAI = (why) =>
  reasons[why] || 'I need AI for a question like this, and it is not set up on this server yet.'
/** An open question while the AI cannot answer. Something that is only near it would be the wrong answer. */
const beyond = ({ db, scope, why, question }) => ({
  text: say`${withoutAI(why)}`,
  ask: true,
  action: why === 'cloud' ? settings : undefined,
  options: passing.has(why) && question.length <= 120 ? [question] : db.rows.length ? starters : first,
  scope: { ...scope, topic: undefined },
})

module.exports = {
  help({ help: topic }) {
    const [text, action] = help[topic]
    return { text: say`${text}`, action, scope: {} }
  },
  refuse({ why }) {
    const [text, action] = refusals[why]
    return { text: say`${text}`, action, refused: true, follow: starters.slice(0, 2), scope: {} }
  },
  hello: ({ db, question }) => ({
    text: /\bthank/i.test(question)
      ? say`You are welcome. Ask me anything else about your money.`
      : say`Ask me about your spending, savings, cash, bills, loans or goals. You can also describe an expense or a bill, and I prepare it for you to check. I never save anything by myself.`,
    options: db.rows.length ? starters : ['120 lunch today', 'Wi-Fi 799 monthly on the 29th'],
    scope: {},
  }),
  beyond,
  unclear: (found) => ({
    ...beyond(found),
    // Someone who uses AI should hear why it did not help. For everybody else this is all there is to say.
    ...(found.why !== 'cloud' && reasons[found.why]
      ? {}
      : {
          text: say`I am not sure what you mean. Try one of these, or name a category, a period or a bill.`,
        }),
  }),
  empty: () => ({
    text: say`Nothing is recorded yet, so there is nothing to work out. Add your first expense, or describe it here.`,
    action: open('Add an entry', 'entry'),
    options: ['120 lunch today'],
    scope: {},
  }),
}
