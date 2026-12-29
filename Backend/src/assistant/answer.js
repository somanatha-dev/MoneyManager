// One question in, one checked answer out. All figures are worked out here, from this ledger only.
const talk = require('./talk')
const spending = require('./spending')
const planning = require('./planning')
const habits = require('./habits')
const { say } = require('./parts')
const { answer: shape } = require('./shape')
const { clean } = require('./understand')

/** What can be answered without a single entry. */
const always = new Set([
  'help',
  'hello',
  'refuse',
  'unclear',
  'beyond',
  'entries',
  'bills',
  'goal',
  'budget',
  'setup',
  'hint',
  'due',
  'bill',
  'regular',
  'goals',
  'whatif',
  'cash',
  'debt',
])
const makers = { ...spending, ...planning, ...habits, ...talk }

/**
 * `{ answer, scope, facts }`. `facts` are figures that the AI may refer to by name, when there is something to
 * explain. `answer.proposal` has a draft that is not saved anywhere yet.
 */
function answerTo(question, understood, db, today) {
  const { topic } = understood
  const make = !db.rows.length && !always.has(topic) ? talk.empty : makers[topic]
  const { scope: next, facts, ask, ...answer } = make({ ...understood, db, today, question })
  const proposal = answer.proposal && { id: '0'.repeat(24), ...answer.proposal }
  const checked = shape.parse(clean({ source: undefined, ...answer, text: answer.text || say``, proposal }))
  return {
    answer: checked,
    facts,
    scope: clean({
      ...(next || understood.scope),
      topic: next?.topic === undefined && ask && ['unclear', 'beyond'].includes(topic) ? undefined : topic,
    }),
  }
}

module.exports = { answerTo }
