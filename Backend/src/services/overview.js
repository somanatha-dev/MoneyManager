// The first page of the super admin page: totals of how the app is used, and what needs a look. Which person used what
// never leaves this file, and a small number of people is not said at all.
const { fewest, parts } = require('../../../Frontend/src/domain/counted.js')
const { shift, weekStart } = require('../../../Frontend/src/domain/model.js')
const { daysShown, manyRefused, weeksShown } = require('../../../Frontend/src/domain/overview.js')
const { isTight } = require('../../../Frontend/src/domain/reports.js')
const { allowedNow } = require('../../../Frontend/src/domain/rules.js')
const { usedOf } = require('./allowed')
const { flush } = require('./counting')
const { limits: emails } = require('./email')
const { spaceOf } = require('./space')

const day = 86400000
const sumOf = (list, pick) => list.reduce((sum, item) => sum + (pick(item) ?? 0), 0)

/**
 * How many of those who said yes used each part in the last 7 days. Of a few it only says that there are some, and while
 * there are only a few who said yes, nothing at all: even "nobody" would say something about each of them.
 */
async function usedParts(s, today) {
  const since = shift(today, -6)
  const [found = {}] = await s.users.aggregate([
    { $match: { role: 'Member', removed: { $exists: false }, 'prefs.counted': true } },
    {
      $group: {
        _id: null,
        yes: { $sum: 1 },
        ...Object.fromEntries(
          parts.map(({ id }) => [id, { $sum: { $cond: [{ $gte: ['$used.' + id, since] }, 1, 0] } }])
        ),
      },
    },
  ])
  const shown = (count = 0) => (count && count < fewest ? null : count)
  const yes = found.yes ?? 0
  return {
    yes,
    parts: yes < fewest ? null : Object.fromEntries(parts.map(({ id }) => [id, shown(found[id])])),
  }
}

/** For each calendar week how many people used the app, by the last day of it that was counted. */
function weeksOf(counts, today, sinceMonday) {
  const weeks = new Map()
  for (const { _id, week = 0 } of counts) weeks.set(weekStart(_id), week)
  // A week that still runs only has the days since Monday.
  weeks.set(weekStart(today), sinceMonday)
  return [...weeks].map(([from, active]) => ({ from, active }))
}

/** What somebody should look at, the most important first. Frontend/src/domain/overview.js has the words. */
async function findings(s, config, { today, counts, space }) {
  const [asking, fresh] = await Promise.all([
    s.users
      .find({ 'stopped.review': { $exists: true }, removed: { $exists: false } }, { name: 1 })
      .sort({ 'stopped.review.at': 1 })
      .lean(),
    s.reports.countDocuments({ state: 'new' }),
  ])
  const on = (date) => counts.find(({ _id }) => _id === date)
  const wasFull = (date) => !!on(date)?.full?.answers
  const refused = Math.max(...[today, shift(today, -1)].map((date) => on(date)?.refused ?? 0))
  return [
    ...asking.map(({ _id, name }) => ({ id: 'review', person: String(_id), name })),
    ...(['off', 'failing'].includes(config.email?.() ?? 'off') ? [{ id: 'email' }] : []),
    ...(space && isTight(space) ? [{ id: 'space' }] : []),
    ...(refused >= manyRefused ? [{ id: 'refused', count: refused }] : []),
    ...(fresh ? [{ id: 'reports', count: fresh }] : []),
    // Today may not be over yet.
    ...([1, 2, 3].every((ago) => wasFull(shift(today, (wasFull(today) ? 1 : 0) - ago)))
      ? [{ id: 'ai' }]
      : []),
  ]
}

async function read(s, config, today) {
  // What was counted a moment ago belongs to it. If that cannot be written now, the page shows what is there.
  await flush(s, today).catch(() => {})
  const monday = weekStart(today)
  const isPerson = { role: 'Member', removed: { $exists: false } }
  const [counts, sinceMonday, used, all, own, sent, space, first] = await Promise.all([
    s.counts
      .find({ _id: { $gte: shift(monday, (1 - weeksShown) * 7) } })
      .sort({ _id: 1 })
      .lean(),
    s.users.countDocuments({ ...isPerson, seen: { $gte: monday } }),
    usedParts(s, today),
    s.rules.findById('all').lean(),
    usedOf(s, ['answers', 'help'], today),
    s.emailbudget.findById('all').lean(),
    spaceOf(s).catch(() => undefined),
    s.counts
      .findOne({ week: { $exists: true } }, { _id: 1 })
      .sort({ _id: 1 })
      .lean(),
  ])
  const from = shift(today, 1 - daysShown)
  const days = counts.filter(({ _id }) => _id >= from && _id <= today)
  const now = days.find(({ _id }) => _id === today) ?? {}
  const { total } = allowedNow({ all }, today)
  const reached = (id) => sumOf(days, ({ reached }) => reached?.[id])
  const speed = {}
  for (const { _id, speed: counted = {} } of days)
    if (_id > shift(today, -7))
      for (const [id, count] of Object.entries(counted)) speed[id] = (speed[id] ?? 0) + count
  const { people = 0, active = 0, week = 0, month = 0 } = now
  return {
    since: first?._id ?? null,
    people: { all: people, today: active, week, month, yes: used.yes },
    days: days.map(({ _id, active = 0, broke, refused = 0, braked = 0, failed = 0 }) => ({
      ...{ day: _id, active, refused, braked, failed },
      broke: (broke?.crash ?? 0) + (broke?.error ?? 0),
    })),
    weeks: weeksOf(
      counts.filter(({ week }) => week !== undefined),
      today,
      sinceMonday
    ),
    parts: used.parts,
    limits: {
      ...Object.fromEntries(
        ['answers', 'help'].map((id) => [id, { used: own[id], most: total[id], reached: reached(id) }])
      ),
      reports: { reached: reached('reports') },
    },
    emails: {
      used: (sent?.sent ?? []).filter(({ at }) => at.getTime() > Date.now() - day).length,
      most: emails.perDay,
    },
    ...(space ? { space } : {}),
    speed,
    look: await findings(s, config, { today, counts, space }),
  }
}

module.exports = { read }
