// Counts how the app is used, for the super admin page. No request waits for it: everything is added up in memory and
// written every few minutes. What is kept about a person is only the last day on which they used the app, and of those who
// said yes also the last day for each of its parts. Everything else is a total of a day, without anybody's name.
const { shift } = require('../../../Frontend/src/domain/model.js')
const { speedOf } = require('../../../Frontend/src/domain/overview.js')
const { isSuper } = require('../../../Frontend/src/domain/people.js')

/** The totals are kept for about 13 months. */
const keptFor = 400 * 86400000

/** Which part of the app a request belongs to, by its method and its path in the list of requests. */
const partBy = [
  [/^(post|patch|delete) \/entries\b/, 'entries'],
  [/^(post|patch) \/bills\b/, 'bills'],
  [/^put \/reviews\b/, 'check'],
  [/^patch \/plan$/, 'plan'],
  [/^(post|patch|delete) \/goals\b/, 'goals'],
  [/^post \/assistant\/(turns|proposals)\b/, 'ask'],
  [/^post \/exports$/, 'files'],
  [/^(get \/backups\/export|post \/imports\/:importId\/commit)$/, 'backup'],
]
const partOf = (request) => partBy.find(([pattern]) => pattern.test(request))?.[1]

// ---- In memory

const waiting = new WeakMap()
function bufferOf(s) {
  if (!waiting.has(s)) waiting.set(s, { people: new Map(), days: new Map() })
  return waiting.get(s)
}
/** Adds to a total of one day, such as "reached.answers". */
function add(s, day, field, by = 1) {
  const { days } = bufferOf(s)
  if (!days.has(day)) days.set(day, {})
  const totals = days.get(day)
  totals[field] = (totals[field] ?? 0) + by
}
/** Somebody used the app, and maybe one of its parts. */
function mark(s, user, day, part) {
  const { people } = bufferOf(s)
  const id = String(user)
  const old = people.get(id) ?? { user, day, used: {} }
  people.set(id, { ...old, day, used: part ? { ...old.used, [part]: day } : old.used })
}

const said = new WeakMap()
/** The same, but only once a day for each person. Somebody at a limit may try it many times, and the app by itself as well. */
function addOnce(s, day, field, who = 'all') {
  if (said.get(s)?.day !== day) said.set(s, { day, done: new Set() })
  const { done } = said.get(s)
  const name = field + ' ' + who
  if (done.has(name)) return
  done.add(name)
  add(s, day, field)
}

/** Looks at every answer once it is on its way. */
const watchAnswers = (s) => (req, res, next) => {
  const started = performance.now()
  res.on('finish', () => {
    const { me, today, method, route } = req
    const request = route ? `${method.toLowerCase()} ${route.path}` : ''
    const { statusCode: status } = res
    // The AI and the files take as long as they take, and a host asks for /health all the time.
    if (request && !/ \/(health|assistant|exports|imports)\b/.test(request))
      add(s, today, 'speed.' + speedOf(performance.now() - started))
    if (status >= 500) add(s, today, 'failed')
    if (status === 429) add(s, today, 'braked')
    if (status === 401 && / \/auth\/sessions\b/.test(request)) add(s, today, 'refused')
    if (!me || isSuper(me) || req.byItself || status >= 400) return
    mark(s, me._id, today, me.prefs?.counted ? partOf(request) : undefined)
  })
  next()
}

// ---- In the database

const since = (day) => ({ $cond: [{ $gte: ['$seen', day] }, 1, 0] })
/** How many people there are, and how many of them have used the app lately. */
async function peopleNow(s, today) {
  const [found] = await s.users.aggregate([
    { $match: { role: 'Member', removed: { $exists: false } } },
    {
      $group: {
        _id: null,
        people: { $sum: 1 },
        active: { $sum: since(today) },
        week: { $sum: since(shift(today, -6)) },
        month: { $sum: since(shift(today, -27)) },
      },
    },
  ])
  const { _id, ...counted } = found ?? { people: 0, active: 0, week: 0, month: 0 }
  return counted
}

/** Writes down what was counted since the last time. What cannot be written waits for the next time. */
async function flush(s, today) {
  const { people, days } = bufferOf(s)
  waiting.delete(s)
  try {
    const seen = [...people.values()].map(({ user, day }) => ({
      updateOne: { filter: { _id: user }, update: { $max: { seen: day } } },
    }))
    const used = [...people.values()]
      .filter(({ used }) => Object.keys(used).length)
      .map(({ user, used }) => ({
        updateOne: {
          // They may have said no a moment ago.
          filter: { _id: user, 'prefs.counted': true },
          update: {
            $max: Object.fromEntries(Object.entries(used).map(([part, day]) => ['used.' + part, day])),
          },
        },
      }))
    if (seen.length) await s.users.bulkWrite([...seen, ...used])
    people.clear()
    const now = await peopleNow(s, today)
    const total = (day, update) => {
      const expires = new Date(Date.parse(day) + keptFor)
      return s.counts.updateOne({ _id: day }, { ...update, $setOnInsert: { expires } }, { upsert: true })
    }
    await total(today, { $set: now })
    for (const [day, totals] of days) {
      await total(day, { $inc: totals })
      days.delete(day)
    }
  } catch (error) {
    for (const { user, day, used } of people.values()) {
      mark(s, user, day)
      for (const part of Object.keys(used)) mark(s, user, day, part)
    }
    for (const [day, totals] of days) for (const [field, by] of Object.entries(totals)) add(s, day, field, by)
    throw error
  }
}

/** Forgets what somebody used, as soon as they say no. */
async function forget(s, user) {
  const old = bufferOf(s).people.get(String(user))
  if (old) old.used = {}
  await s.users.updateOne({ _id: user }, { $unset: { used: 1 } })
}

/** Writes every five minutes, and once more when the server stops. */
function keepCounting(s, clock) {
  const run = () =>
    flush(s, clock().slice(0, 10)).catch((error) =>
      console.error('Counting failed', error.name, error.code || '')
    )
  const timer = setInterval(run, 300000)
  timer.unref()
  run()
  return () => {
    clearInterval(timer)
    return run()
  }
}

module.exports = { add, addOnce, flush, forget, keepCounting, partOf, watchAnswers }
