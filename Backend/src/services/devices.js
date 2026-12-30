// Where somebody is signed in, and how they sign out a phone that is not in their hands any more.
const { Types } = require('mongoose')
const { clock } = require('../../../Frontend/src/domain/model.js')
const { check, cookie, digest, lifetimes, token } = require('../middlewares/access')

const days = 86400000
/** Longer than any session can last. */
const keptFor = 200 * days
const isKey = (value) => /^[\w-]{43}$/.test(value ?? '')

const browsers = [
  ['Edge', /\bEdg(?:e|A|iOS)?\//],
  ['Opera', /\bOPR\//],
  ['Samsung Internet', /\bSamsungBrowser\//],
  ['Firefox', /\b(?:Firefox|FxiOS)\//],
  ['Chrome', /(?:Chrome|Chromium|CriOS)\//],
  ['Safari', /\bSafari\//],
]
const systems = [
  ['Android', /\bAndroid\b/],
  ['iPhone', /\biPhone\b/],
  ['iPad', /\biPad\b/],
  ['Windows', /\bWindows\b/],
  ['Chromebook', /\bCrOS\b/],
  ['Mac', /\bMac OS X\b/],
  ['Linux', /\bLinux\b/],
]
/** "Chrome on Windows". Only words from the lists above are kept, never what the browser says about itself. */
function browserOf(agent = '') {
  const [browser, system] = [browsers, systems].map((list) => list.find(([, sign]) => sign.test(agent))?.[0])
  return browser && system ? `${browser} on ${system}` : browser || (system ? 'A browser on ' + system : '')
}

/**
 * Finds the device again that somebody signs in with, or makes a new one. A phone says its name and the `key` it was
 * given the last time, a browser has it in a cookie. The key is a new one each time, so one that somebody else has
 * planted or copied is worth nothing after the next sign-in.
 */
async function remember(s, req, user, said) {
  const channel = req.native ? 'native' : 'web'
  const old = req.native ? said?.key : cookie(req, 'mm_device')
  const now = new Date()
  const about = {
    channel,
    name: (req.native ? said?.name : browserOf(req.get('user-agent'))) ?? '',
    expires: new Date(now.getTime() + keptFor),
  }
  // Version 1 would not keep a key.
  const key = !req.native || said ? token() : ''
  if (key) about.secret = digest(key)
  const known =
    isKey(old) &&
    (await s.devices.findOneAndUpdate(
      { user, secret: digest(old) },
      { $set: about },
      { projection: { _id: 1 } }
    ))
  const { _id } = known || (await s.devices.create({ ...about, user, first: now }))
  return { device: _id, key }
}

/** Sessions that still open something. */
const open = ({ _id: user, epoch }) => ({ user, epoch, expires: { $gt: new Date() } })
const mostOf = ({ channel, created }) => created.getTime() + lifetimes[channel].most

/** Sessions from before there was a list of devices get one, so that they can be signed out like all others. */
async function complete(s, session) {
  const { _id, user, channel, created } = session
  const device = await s.devices.create({
    ...{ user, channel, first: created },
    expires: new Date(Date.now() + keptFor),
  })
  const { modifiedCount } = await s.sessions.updateOne(
    { _id, device: { $exists: false } },
    { $set: { device: device._id } }
  )
  if (modifiedCount) return { ...session, device: device._id }
  // Another request was first.
  await s.devices.deleteOne({ _id: device._id })
  return s.sessions.findById(_id).lean()
}

/** Every device that is signed in now. The one that asks comes first, then the one that was used last. */
async function list(s, req) {
  const { me } = req
  const found = (await s.sessions.find(open(me)).lean()).filter((x) => mostOf(x) > Date.now())
  const sessions = []
  for (const session of found) {
    const whole = session.device ? session : await complete(s, session)
    if (whole) sessions.push(whole)
  }
  const devices = await s.devices.find({ _id: { $in: sessions.map((x) => x.device) }, user: me._id }).lean()
  const at = (date) => clock(date.getTime()).slice(0, 16)
  const here = req.session._id.toString('hex')
  return devices
    .map(({ _id, name, channel, first }) => {
      const own = sessions.filter((x) => _id.equals(x.device))
      const seen = (x) => (x.seen ?? x.created).getTime()
      const last = own.reduce((a, b) => (seen(b) > seen(a) ? b : a))
      return {
        order: seen(last),
        current: own.some((x) => x._id.toString('hex') === here),
        ...{ id: String(_id), name, channel, first: at(first), seen: at(new Date(seen(last))) },
        ...(last.app ? { app: last.app } : {}),
      }
    })
    .sort((a, b) => b.current - a.current || b.order - a.order)
    .map(({ order: _, ...device }) => device)
}

/** Ends everything that one device can do. It notices with its next request, and then clears its copy of the entries. */
async function signOut(s, { me, params }) {
  const { id } = params
  check(Types.ObjectId.isValid(id) && id.length === 24, 'That device is not in your list.', 404, 'NOT_FOUND')
  await s.transaction(async (session) => {
    const { deletedCount } = await s.devices.deleteOne({ _id: id, user: me._id }, { session })
    check(deletedCount, 'That device is not in your list.', 404, 'NOT_FOUND')
    await s.sessions.deleteMany({ user: me._id, device: id }, { session })
  })
}
const signOutOthers = (s, { me, session: here }) =>
  s.transaction(async (session) => {
    await s.sessions.deleteMany({ user: me._id, _id: { $ne: here._id } }, { session })
    await s.devices.deleteMany({ user: me._id, _id: { $ne: here.device ?? null } }, { session })
  })

module.exports = { browserOf, keptFor, list, remember, signOut, signOutOthers }
