// What a question may bring with it, and what an answer may contain. Both are checked before they are used.
const { z, strict, text, id, day, level, positive } = require('../services/validation')

const topics = [
  ...['spending', 'list', 'compare', 'selection', 'top', 'largest', 'average', 'chart'],
  ...['savings', 'income', 'invest', 'cash', 'flow', 'debt', 'limit', 'pace', 'review', 'since'],
  ...['days', 'times', 'part', 'sides'],
  ...['due', 'bill', 'regular', 'goals', 'purchase', 'whatif'],
  ...['entries', 'bills', 'goal', 'budget', 'setup', 'hint'],
  ...['help', 'hello', 'refuse', 'unclear', 'open'],
]

/** What a chat is about. A device sends it back, so it says where to look and never what was found. */
const scope = strict({
  topic: z.enum(topics),
  from: day,
  to: day,
  unit: z.enum(['day', 'week', 'month', 'year', 'custom']),
  period: text().max(60),
  cats: z.array(id).max(50),
  name: text().max(200),
  level,
  over: positive,
  atLeast: positive,
  under: positive,
  atMost: positive,
  text: text().max(60),
  fixed: z.boolean(),
  /** Entries or a filter that was on the screen, and what that screen called it. */
  label: text().max(160),
  ids: z.array(id).max(300),
  types: z.array(z.enum(['expense', 'income', 'salary', 'invest', 'borrow', 'repay'])).max(6),
  /** A day someone picked in a chart. */
  point: day,
  bill: id,
  /** The stretch of time to compare with, when the question names one. */
  base: strict({ from: day, to: day, period: text().max(60) }),
  /** What someone assumed in "what if" and "can I spend". */
  cost: positive,
}).partial()

const whole = z.int().min(-9999999999999).max(9999999999999)
const words = (most) => z.string().max(most)
const money = strict({ money: whole, sign: z.boolean().optional() })
const parts = z.array(z.union([words(600), money])).max(60)
const filter = scope
  .pick({ from: true, to: true, cats: true, level: true, over: true, atLeast: true, under: true })
  .extend({
    atMost: positive,
    text: words(60),
    fixed: z.boolean(),
    ids: z.array(id).max(300),
    types: scope.shape.types.unwrap(),
  })
  .partial()
const place = z.union([
  strict({ page: z.enum(['Home', 'Activity', 'Plan', 'Reports', 'Bills', 'Profile']) }),
  strict({
    open: words(20),
    with: z.record(z.string(), z.union([words(100), z.number(), z.boolean()])).optional(),
  }),
])

const answer = strict({
  text: z.array(z.union([words(3000), money])).max(60),
  metrics: z
    .array(
      strict({
        name: words(120),
        value: whole.nullable(),
        filter: filter.optional(),
        note: words(120).optional(),
        /** A share or a number, for a figure that is not an amount. */
        shown: words(20).optional(),
        /** How a figure was worked out. */
        how: parts.optional(),
      })
    )
    .max(14)
    .optional(),
  groups: strict({
    title: words(120),
    list: z.array(strict({ name: words(160), diff: whole, now: filter, then: filter })).max(12),
  }).optional(),
  bars: strict({
    title: words(120),
    list: z.array(strict({ name: words(160), value: whole, filter: filter.optional() })).max(12),
  }).optional(),
  rows: strict({ filter, count: z.int(), total: whole }).optional(),
  bills: z
    .array(
      strict({ key: words(210), name: words(160), due: day, amount: whole.nullable(), estimate: z.boolean() })
    )
    .max(30)
    .optional(),
  proposal: strict({
    id: z.string().length(24),
    kind: z.enum(['entries', 'bills', 'goal', 'budget', 'setup', 'hint']),
    draft: z.unknown(),
  }).optional(),
  options: z.array(words(120)).max(6).optional(),
  action: strict({ label: words(60), to: place }).optional(),
  follow: z.array(words(160)).max(4).optional(),
  source: parts.optional(),
  /** Sentences chosen by the AI. Their amounts are filled in here from checked figures. */
  points: z
    .array(strict({ text: parts, possible: z.boolean() }))
    .max(4)
    .optional(),
  /** The AI wrote the text. Its figures are from here all the same. */
  by: z.literal('ai').optional(),
  /** Whether an explanation is on its way, and why there is none. */
  explain: z.enum(['wait', 'done', 'none']).optional(),
  notice: words(40).optional(),
  refused: z.boolean().optional(),
})

/** An answer of our own, ready to be sent. A wrong one is a mistake in here, and not of whoever asked. */
function complete(made) {
  const { data, error } = answer.safeParse(made)
  if (error) throw Error('An answer has the wrong shape.')
  return data
}

module.exports = { answer, complete, parts, scope }
