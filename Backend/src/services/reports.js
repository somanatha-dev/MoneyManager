// What broke, and for whom. Only the super admin can read it. What a report may say is decided in
// Frontend/src/domain/report.js. The app does that before it sends one, and the server does it once more.
const { createHash } = require('node:crypto')
const { z } = require('zod')
const { Types } = require('mongoose')
const { clock } = require('../../../Frontend/src/domain/model.js')
const {
  cleanNote,
  cleanPlace,
  cleanScreen,
  cleanWhat,
  placeOf,
} = require('../../../Frontend/src/domain/report.js')
const { check } = require('../middlewares/access')
const { add } = require('./counting')
const { browserOf } = require('./devices')
const { text } = require('./validation')
const { readable } = require('./where')

const day = 86400000
const keptFor = 90 * day
/** Of one person. Nobody can fill the database with reports. */
const most = 100

const line = (length) => text().trim().max(length)
const bodies = {
  report: z.strictObject({
    kind: z.enum(['crash', 'error']),
    what: line(200),
    place: z.array(line(200)).max(12),
    screen: line(50).default(''),
    app: line(40).default(''),
    system: line(40).default(''),
    device: line(40).default(''),
    note: text().max(500).default(''),
    /** How many seconds ago it was. A phone that has crashed says so the next time it is opened. */
    ago: z
      .int()
      .min(0)
      .max(keptFor / 1000)
      .default(0),
    /** The report itself has arrived before. This only brings what the person wrote about it. */
    added: z.boolean().default(false),
  }),
  change: z.strictObject({ state: z.enum(['seen', 'solved']) }),
}
const only = (pattern, value) => (pattern.test(value) ? value : '')

/** Counts it, or keeps it as a new one. */
async function keep(s, user, { at, note, added, ...report }) {
  const { kind, source, what, place, app } = report
  const print = createHash('sha256')
    .update(JSON.stringify([source, kind, what, place.slice(0, 3), app]))
    .digest('base64url')
  // The words come from outside. In a step like this one, "$count" would otherwise mean a field.
  const plain = (fields) =>
    Object.fromEntries(Object.entries(fields).map(([name, value]) => [name, { $literal: value }]))
  const more = added ? { $cond: [{ $gt: ['$count', 0] }, 0, 1] } : 1
  const change = () =>
    s.reports.collection.findOneAndUpdate(
      { user: user ?? { $exists: false }, print },
      [
        {
          $set: {
            ...plain(report),
            count: { $toInt: { $add: [{ $ifNull: ['$count', 0] }, more] } },
            first: { $min: ['$first', at] },
            last: { $max: ['$last', at] },
            expires: { $max: ['$expires', new Date(at.getTime() + keptFor)] },
            note: note ? { $literal: note } : { $ifNull: ['$note', ''] },
            state: { $cond: [{ $and: [{ $eq: ['$state', 'seen'] }, !note] }, 'seen', 'new'] },
          },
        },
      ],
      { upsert: true, returnDocument: 'after' }
    )
  // Two at once may both be the first. The second try finds what the other one made.
  const { count } = await change().catch((error) => {
    if (error.code !== 11000) throw error
    return change()
  })
  if (!added) add(s, clock(at.getTime()).slice(0, 10), 'broke.' + kind)
  if (count > 1) return
  const old = await s.reports
    .find({ user: user ?? { $exists: false } }, { _id: 1 })
    .sort({ last: -1 })
    .skip(most)
    .lean()
  if (old.length) await s.reports.deleteMany({ _id: { $in: old.map(({ _id }) => _id) } })
}

/** What an app tells about itself. */
async function fromApp(s, req, input) {
  const { me, native } = req
  const note = cleanNote(input.note)
  // Whoever wrote something about it wants it to be read.
  if (me.prefs?.reports === false && !note) return
  const place = cleanPlace(input.place)
  await keep(s, me._id, {
    kind: input.kind,
    source: native ? 'phone' : 'website',
    what: cleanWhat(input.what),
    // The website that this server gives out is squeezed together. Here is what its lines were before.
    place: native ? place : await readable(place),
    screen: cleanScreen(input.screen),
    app: native ? only(/^[\w.]{1,20} \(\w{1,9}\)(?: update-\w{8})?$/, input.app) : '',
    system: native ? only(/^(?:Android|iOS|iPadOS) [\d.]{1,10}$/, input.system) : '',
    device: native ? input.device : browserOf(req.get('user-agent')),
    note,
    added: input.added,
    at: new Date(Date.now() - input.ago * 1000),
  })
}

/** A mistake of this server. Whoever switched reports off is not named. */
async function fromServer(s, err, req) {
  const path = req.route?.path ?? ''
  await keep(s, req.me?.prefs?.reports === false ? undefined : req.me?._id, {
    ...{ kind: 'error', source: 'server', note: '', app: '', system: '', device: '' },
    what: cleanWhat(`${err?.name}: ${err?.message}`),
    place: placeOf(err),
    screen: typeof path === 'string' && path ? `${req.method} ${path}`.slice(0, 80) : '',
    at: new Date(),
  })
}

const short = { place: 0, note: 0, print: 0, expires: 0 }
async function named(s, found) {
  const people = await s.users
    .find({ _id: { $in: found.map((x) => x.user).filter(Boolean) } }, { name: 1 })
    .lean()
  const names = Object.fromEntries(people.map((u) => [u._id, u.name]))
  const at = (date) => clock(date.getTime()).slice(0, 16)
  return found.map(({ _id, user, print: _, expires: __, first, last, ...report }) => ({
    ...report,
    id: String(_id),
    who: names[user] ?? '',
    first: at(first),
    last: at(last),
  }))
}
const unknown = 'That report is gone.'
function idOf({ params }) {
  check(/^[0-9a-f]{24}$/.test(params.id), unknown, 404, 'NOT_FOUND')
  return new Types.ObjectId(params.id)
}
async function whole(s, found) {
  check(found, unknown, 404, 'NOT_FOUND')
  return (await named(s, [found]))[0]
}

const list = async (s) => named(s, await s.reports.find({}, short).sort({ last: -1 }).limit(200).lean())
const read = async (s, req) => whole(s, await s.reports.findById(idOf(req)).lean())
async function change(s, req) {
  const { state } = bodies.change.parse(req.body)
  const id = idOf(req)
  return whole(
    s,
    await s.reports.findByIdAndUpdate(id, { $set: { state } }, { returnDocument: 'after' }).lean()
  )
}
async function remove(s, req) {
  const { deletedCount } = await s.reports.deleteOne({ _id: idOf(req) })
  check(deletedCount, unknown, 404, 'NOT_FOUND')
}

module.exports = { bodies, change, fromApp, fromServer, list, read, remove }
