// Tells the super admin by email that there is something to look at. Reports come at most once a day in one email, and a
// database that fills up once a week.
const { randomUUID } = require('node:crypto')
const { isTight } = require('../../../Frontend/src/domain/reports.js')
const { spaceOf } = require('./space')

const day = 86400000

/** Whether it is time for the next email about this. Only one server gets a yes, also after a restart. */
async function claim(s, about, wait, now) {
  const found = await s.emailbudget.collection
    .findOneAndUpdate(
      { _id: about, sent: { $not: { $elemMatch: { at: { $gt: new Date(now - wait) } } } } },
      { $set: { sent: [{ id: randomUUID(), at: new Date(now) }] } },
      { upsert: true, returnDocument: 'after' }
    )
    // It is there already and was used too short a time ago.
    .catch((error) => {
      if (error.code !== 11000) throw error
    })
  return !!found
}

async function tell(s, { notify, origin }, now = Date.now()) {
  if (!notify) return
  const boss = await s.users.findOne({ role: 'Super admin', on: true, verified: true }, { email: 1 }).lean()
  if (!boss) return
  const last = (await s.emailbudget.findById('reports').lean())?.sent[0]?.at ?? new Date(0)
  let fresh = await s.reports.countDocuments({ state: 'new', last: { $gt: last } })
  if (fresh && !(await claim(s, 'reports', day, now))) fresh = 0
  const space = await spaceOf(s).catch(() => null)
  const isFull = space && isTight(space) && (await claim(s, 'space', 7 * day, now))
  const full = isFull ? Math.round((space.used / space.most) * 100) : 0
  if (fresh || full) await notify(boss.email, { fresh, full }, origin)
}

/** Looks every ten minutes. */
function keepTelling(s, config) {
  const run = () =>
    tell(s, config).catch(({ name, message }) =>
      // A message from the database can hold its address.
      console.error('Notice not sent.', name.startsWith('Mongo') ? name : message)
    )
  const timer = setInterval(run, 600000)
  timer.unref()
  return () => clearInterval(timer)
}

module.exports = { keepTelling, tell }
