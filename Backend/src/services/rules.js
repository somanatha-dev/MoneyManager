// What the super admin changes: switches and limits, for everyone or for one person.
const {
  changeText,
  current,
  hasRules,
  numbers,
  switches,
  withChange,
} = require('../../../Frontend/src/domain/rules.js')
const { shift } = require('../../../Frontend/src/domain/model.js')
const { check, conflict, revision } = require('../middlewares/access')
const limit = require('../export/limit')
const { rulesOf, usedOf } = require('./allowed')
const { audit } = require('./identity')
const { asSuper, find } = require('./people')
const { day, strict, z } = require('./validation')

const number = z.enum(Object.keys(numbers))
const value = z.int().min(1).nullable()
const bodies = {
  /** One thing at a time. Without a value, a number is again what it was before anybody changed it. */
  change: z.union([
    strict({
      switch: z.enum(switches.map(({ id }) => id)),
      on: z.boolean(),
      until: day.optional(),
    }),
    strict({ number, most: value }),
    strict({ number, total: value }),
  ]),
}

/** What the apps get. Without rules there is nothing in any of the three. */
function shown(rules, today) {
  const { revision = 0, off, most = {}, total = {} } = current(rules, today)
  return { revision, off, most, total }
}
const everyone = 'all'

/** The rules for everyone, how much of them is used, and the people who have some of their own. */
async function readAll(s, today) {
  const [all, own, used] = await Promise.all([
    s.rules.findById(everyone).lean(),
    s.rules.find({ _id: { $ne: everyone } }).lean(),
    usedOf(s, ['answers', 'help'], today),
  ])
  const people = own.map((rules) => ({ id: rules._id, ...shown(rules, today) })).filter(hasRules)
  return { ...shown(all, today), used, people }
}
/** The same for one person, with what they have used. Never what for. */
async function readOne(s, { _id }, today) {
  const { all, own } = await rulesOf(s, _id)
  const used = await usedOf(s, ['answers', 'help'], today, _id)
  const most = own?.most?.reports ?? all?.most?.reports ?? numbers.reports.most
  const { used: reports } = await limit.read(s, _id, { most })
  return { ...shown(own, today), used: { ...used, reports } }
}

const personOf = (s, req) => (req.params.id ? find(s, req.me, req) : null)
async function read(s, req) {
  const u = await personOf(s, req)
  return u ? readOne(s, u, req.today) : readAll(s, req.today)
}

async function change(s, req) {
  const input = bodies.change.parse(req.body)
  const u = await personOf(s, req)
  if (input.until) {
    check(!input.on, 'Only something that is off can end by itself.')
    check(input.until > req.today && input.until <= shift(req.today, 366), 'Choose a day within a year.')
  }
  if ('total' in input) {
    check(!u, 'This is for everyone together.')
    const { highestTotal } = numbers[input.number]
    check(highestTotal && (input.total ?? 1) <= highestTotal, 'Choose a smaller number.')
  } else if (input.number)
    check((input.most ?? 1) <= numbers[input.number].highest, 'Choose a smaller number.')

  const _id = u ? String(u._id) : everyone
  const seen = revision(req)
  await s.transaction(async (session) => {
    const me = await asSuper(s, session, req)
    const old = await s.rules.findById(_id).session(session).lean()
    if (seen !== (old?.revision ?? 0)) conflict()
    const next = { ...withChange(old, input), revision: seen + 1 }
    await s.rules.replaceOne({ _id, ...(old ? { revision: seen } : {}) }, next, { upsert: !old, session })
    await audit(s, session, me._id, u?._id, 'rule', changeText(old, input))
  })
  return u ? readOne(s, u, req.today) : readAll(s, req.today)
}

module.exports = { bodies, change, read }
