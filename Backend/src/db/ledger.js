// Reads and saves ledgers. A save only touches what it changes, however long the ledger is.
const { isDeepStrictEqual: equal } = require('node:util')
const { Types } = require('mongoose')
const { digest, conflict, revision, check, fail } = require('../middlewares/access')
const { validateLedger } = require('../services/validation')
const { kept } = require('../models/Removal')
const { shift } = require('../../../Frontend/src/domain/model.js')
const { clean, empty } = require('./cleaner')
const { checked, echo, lists, month, monthText, reviewed, settings } = require('./shape')

const hour = 3600000
const largestLedger = 100000
const recheck = 'Recheck the backup before restoring.'
/** Entries in the order they were saved. Everything else in the order it was made. */
const inOrder = (kind) => (kind === 'rows' ? { rev: 1, _id: 1 } : { _id: 1 })
const kinds = Object.keys(lists)

// ---- Reading

/** Says which ledger a device has, how new it is, and when it was read. Devices send it back as it is. */
const markOf = (head, today) => [head._id, head.revision, today.replaceAll('-', '')].join('.')
/** The revision to catch up from, or 0 when the device has to read everything. */
function follows(head, mark, today) {
  const [, id, rev, read] = /^([0-9a-f]{24})\.(\d{1,10})\.(\d{8})$/.exec(mark || '') || []
  const oldest = shift(today, 7 - kept).replaceAll('-', '')
  return id === String(head._id) && Number(rev) <= head.revision && read >= oldest ? Number(rev) : 0
}

/** A whole ledger, or only what is new since a mark, exactly as it was at one moment. */
async function read(s, owner, today, mark) {
  const session = await s.db.startSession({ snapshot: true })
  try {
    const head = await s.ledgers.findOne({ owner, state: 'active' }).session(session).lean()
    if (!head) return null
    const since = follows(head, mark, today)
    const news = { ledger: head._id, rev: { $gt: since } }
    const list = (kind) =>
      s[lists[kind].name]
        .find(news)
        .sort(inOrder(kind))
        .batchSize(5000)
        .session(session)
        .lean()
        .then((found) => found.map(lists[kind].show))
    const [reviews, gone, ...found] = await Promise.all([
      s.reviews.find(news).session(session).lean(),
      since ? s.removals.find(news).session(session).lean() : [],
      ...kinds.map(list),
    ])
    const contents = Object.fromEntries(kinds.map((kind, i) => [kind, found[i]]))
    const meta = { revision: head.revision, mark: markOf(head, today) }
    if (!since) return { meta, ledger: { ...settings.show(head), ...contents, reviewed: reviewed(reviews) } }
    const removed = {}
    for (const { kind, id } of gone) (removed[kind] ??= []).push(id)
    const changes = {
      ...(head.settled > since ? { settings: settings.show(head) } : {}),
      ...contents,
      removed,
      reviewed: Object.fromEntries(reviews.map((x) => [monthText(x.month), checked.show(x)])),
    }
    return { meta, changes }
  } finally {
    await session.endSession()
  }
}

/** Finds the few records a change can affect. Every filter it is given has an index. */
function finder(s, head) {
  const ledger = head._id
  const all = (kind) =>
    s[lists[kind].name]
      .find({ ledger })
      .sort(inOrder(kind))
      .lean()
      .then((found) => found.map(lists[kind].show))
  const base = Promise.all([all('cats'), all('bills')])
  // Its failure is reported by whoever waits for it, also when something else fails first.
  base.catch(() => {})
  return {
    cats: async () => (await base)[0],
    bills: async () => (await base)[1],
    goals: () => all('goals'),
    hints: () => all('hints'),
    async rows(...filters) {
      if (!filters.length) return []
      const found = await s.entries.find({ $or: filters.map((filter) => ({ ledger, ...filter })) }).lean()
      return found.map(lists.rows.show)
    },
    async earliest() {
      return (await s.entries.find({ ledger }).sort({ at: 1 }).limit(1).lean()).map(lists.rows.show)
    },
    /** The checked days in the months of these dates. */
    async reviewed(...dates) {
      const months = [...new Set(dates.filter(Boolean).map((date) => date.slice(0, 7)))]
      if (!months.length) return {}
      return reviewed(await s.reviews.find({ ledger, month: { $in: months.map(month) } }).lean())
    },
  }
}

// ---- Comparing

const settingsOf = ({ start, opening, included, reminder, enabled, rates, plans }) => ({
  start,
  opening,
  included: included || null,
  reminder,
  enabled,
  rates,
  plans,
})

/** What is different, as pairs of before and after. Undo is the same list the other way round. */
function compare(before, after) {
  const items = []
  for (const kind of kinds) {
    const old = new Map(before[kind].map((x) => [x.id, x]))
    for (const is of after[kind]) {
      const was = old.get(is.id)
      old.delete(is.id)
      if (!was || !equal(was, is)) items.push({ kind, id: is.id, was: was || null, is })
    }
    for (const [id, was] of old) items.push({ kind, id, was, is: null })
  }
  const dates = new Set([...Object.keys(before.reviewed), ...Object.keys(after.reviewed)])
  const days = [...dates]
    .map((date) => ({ date, was: !!before.reviewed[date], is: !!after.reviewed[date] }))
    .filter(({ was, is }) => was !== is)
  const [was, is] = [settingsOf(before), settingsOf(after)]
  return { items, days, settings: equal(was, is) ? null : { was, is } }
}
const swap = ({ was, is, ...rest }) => ({ ...rest, was: is, is: was })
const opposite = ({ items, days, settings }) => ({
  items: items.map(swap),
  days: days.map(swap),
  settings: settings && swap(settings),
})

// ---- Saving

/** The writes for one change. The first one only works if nobody else has saved in the meantime. */
function writesFor(s, head, change, reviewedNow) {
  const ledger = head._id
  const rev = head.revision + 1
  const total = (side) =>
    change.items.reduce((sum, x) => sum + ((x.kind === 'rows' && x[side]?.amount) || 0), 0)
  const count = (side) => change.items.filter((x) => x.kind === 'rows' && x[side]).length
  const more = { entries: count('is') - count('was'), turnover: total('is') - total('was') }
  check(head.entries + more.entries <= largestLedger, 'This ledger is full.', 409, 'LEDGER_FULL')
  check(Number.isSafeInteger(head.turnover + more.turnover), 'Ledger total is too large.')
  const writes = [
    {
      model: 'Ledger',
      name: 'updateOne',
      filter: { _id: ledger, state: 'active', revision: head.revision },
      update: {
        $set: {
          revision: rev,
          ...(change.settings ? { ...settings.store(change.settings.is), settled: rev } : {}),
        },
        $inc: { entries: more.entries, turnover: BigInt(more.turnover) },
      },
    },
  ]
  for (const { kind, id, was, is } of change.items) {
    const { name, store } = lists[kind]
    const model = s[name].modelName
    const document = is && { ...store(is), ledger, rev }
    if (!was) writes.push({ model, name: 'insertOne', document })
    else if (is) writes.push({ model, name: 'replaceOne', filter: { ledger, id }, replacement: document })
    else {
      writes.push({ model, name: 'deleteOne', filter: { ledger, id } })
      writes.push({
        model: 'Removal',
        name: 'insertOne',
        document: { ledger, rev, kind, id, at: new Date() },
      })
    }
  }
  const now = { ...reviewedNow, ...Object.fromEntries(change.days.map(({ date, is }) => [date, is])) }
  for (const text of new Set(change.days.map(({ date }) => date.slice(0, 7)))) {
    const at = month(text)
    const days = checked.store(Object.keys(now).filter((date) => now[date] && date.startsWith(text)))
    writes.push({
      model: 'Review',
      name: 'updateOne',
      filter: { ledger, month: at },
      update: { $set: { days, rev } },
      upsert: true,
    })
    change.months = { ...change.months, [text]: checked.show({ month: at, days }) }
  }
  return writes
}

const isDuplicate = (error) =>
  error.code === 11000 || [...(error.writeErrors?.values() || [])].some((x) => x.code === 11000)

/** Saves all of it or none of it, in one trip to the database and one to confirm. */
async function saveTogether(s, writes) {
  await s.transaction(async (session) => {
    const result = await s.db
      .bulkWrite(writes, { session, ordered: true, verboseResults: true })
      .catch((error) => {
        // The driver hides the reason one level down, and only the reason says that trying again helps.
        throw error.cause && !error.writeErrors?.size ? error.cause : error
      })
    // Someone else was first, so none of this may stay.
    for (const [i, { model, name, filter }] of writes.entries()) {
      if (name !== 'updateOne' || result.updateResults.get(i)?.matchedCount) continue
      if (model === 'Ledger') conflict()
      if (model === 'Proposal' && filter.state === 'open')
        fail(409, 'PROPOSAL_USED', 'This was already saved, cancelled, or is too old. Ask again.')
    }
  })
}

/** What the device needs in order to follow a change it just made. */
function answer({ items, months, settings: changed }) {
  const removed = {}
  const changes = { ...Object.fromEntries(kinds.map((kind) => [kind, []])), removed, reviewed: months || {} }
  for (const { kind, id, is } of items) {
    if (is) changes[kind].push(echo(lists[kind], is))
    else (removed[kind] ??= []).push(id)
  }
  if (changed) changes.settings = echo(settings, changed.is)
  return changes
}

/**
 * Makes one change. The device sends the revision it has seen, so that two devices never overwrite each other,
 * and a key of its own, so that sending the same save twice saves it once.
 */
async function commit(s, req, change) {
  const owner = req.me._id
  const key = req.get('idempotency-key')
  const expected = revision(req)
  check(/^[a-zA-Z0-9_-]{12,100}$/.test(key || ''), 'Idempotency-Key required.', 400)
  const signature = digest(JSON.stringify([req.method, req.path, expected, req.body]))
  const head = req.ledger
  const operation = (undo, whole) => ({
    model: 'Operation',
    name: 'insertOne',
    document: {
      owner,
      key,
      digest: signature,
      revision: expected + 1,
      ...(undo ? { undo } : {}),
      ...(whole ? { whole } : {}),
      expires: new Date(Date.now() + 24 * hour),
    },
  })
  /** The answer to a save that was already made, or nothing. */
  async function again() {
    const done = await s.operations.findOne({ owner, key }).lean()
    if (!done) return null
    check(signature.equals(done.digest.buffer), 'Request key already used.', 409, 'KEY_REUSED')
    const mark = head && !done.whole && markOf({ ...head, revision: expected }, req.today)
    const now = await read(s, owner, req.today, mark)
    const last = now.meta.revision === done.revision && done.undo
    return { ...now, meta: { ...now.meta, operation: last ? key : null, replayed: true } }
  }

  if ((head?.revision ?? 0) !== expected) return (await again()) || conflict()
  let prepared
  try {
    prepared = await change(head, operation)
  } catch (error) {
    // Another save may have gone through while this one was reading. Then the reason it found is not the real one.
    const done = await again()
    if (done) return done
    if (head && !(await s.ledgers.exists({ _id: head._id, state: 'active', revision: expected }))) conflict()
    throw error
  }
  try {
    await saveTogether(s, prepared.writes)
  } catch (error) {
    // The same save can arrive twice at once. The slower one gets the answer of the faster one.
    if (error.code !== 'STALE' && !isDuplicate(error)) throw error
    const done = await again()
    if (done) return done
    if (error.code === 'STALE' || !head) conflict()
    fail(409, 'CONFLICT', 'This record already exists.')
  }
  if (prepared.whole) {
    const now = await read(s, owner, req.today)
    return { ...now, meta: { ...now.meta, operation: prepared.undo ? key : null } }
  }
  const meta = { revision: expected + 1, mark: markOf({ ...head, revision: expected + 1 }, req.today) }
  return { changes: prepared.changes, meta: { ...meta, operation: prepared.undo ? key : null } }
}

/** A change made by one of the rules in services/money.js. It works on the few records it can affect. */
const byRule =
  (s, req, rule, params = req.params) =>
  async (head, operation) => {
    check(head, 'Start a ledger first.', 404, 'NO_LEDGER')
    const input = rule.input ? rule.input.parse(req.body ?? {}) : {}
    const find = finder(s, head)
    // Goals and hints are only read by the rules that change them.
    const {
      rows = [],
      goals = [],
      hints = [],
      reviewed = {},
      ...around
    } = (await rule.read?.(find, input, params)) || {}
    const before = {
      ...settings.show(head),
      rows: [...new Map(rows.map((row) => [row.id, row])).values()],
      cats: await find.cats(),
      bills: await find.bills(),
      goals,
      hints,
      reviewed,
    }
    const after = validateLedger(rule.run(before, input, { ...around, params, today: req.today }), req.now)
    const change = compare(before, after)
    const writes = writesFor(s, head, change, reviewed)
    return { undo: true, writes: [...writes, operation(change)], changes: answer(change) }
  }

/**
 * A change the assistant prepared and the person confirmed. The proposal is used up in the same save, so that a
 * double click, a second tab or a retry can never save it twice.
 */
const byProposal = (s, req, rule, proposal) => async (head, operation) => {
  // The id in the address is the proposal's. The rule must not take it for a record of its own.
  const prepared = await byRule(s, req, rule, {})(head, operation)
  const used = {
    model: 'Proposal',
    name: 'updateOne',
    filter: {
      _id: proposal._id,
      owner: req.me._id,
      ledger: head._id,
      state: 'open',
      until: { $gt: new Date() },
    },
    update: { $set: { state: 'done', operation: req.get('idempotency-key') } },
  }
  return { ...prepared, writes: [...prepared.writes, used] }
}

/** Puts back what the last save changed. */
const undo = (s, req) => async (head, operation) => {
  const last = await s.operations
    .findOne({ owner: req.me._id, key: req.params.operation, expires: { $gt: new Date() } })
    .lean()
  check(
    head && last?.undo && last.revision === head.revision,
    'This change can no longer be undone.',
    409,
    'UNDO_EXPIRED'
  )
  if (last.undo.ledger)
    return { whole: true, writes: [...swapLedgers(head, last.undo.ledger, 'retired'), operation(null, true)] }
  const change = opposite(last.undo)
  const checkedDays = await finder(s, head).reviewed(...change.days.map(({ date }) => date))
  const writes = writesFor(s, head, change, checkedDays)
  // What came from a proposal can be confirmed again after it was undone.
  const reopen = {
    model: 'Proposal',
    name: 'updateOne',
    filter: { ledger: head._id, owner: req.me._id, state: 'done', operation: last.key },
    update: { $set: { state: 'open' }, $unset: { operation: 1 } },
  }
  return { writes: [...writes, reopen, operation()], changes: answer(change) }
}

// ---- Starting, and restoring a backup

/** Everything in a new ledger, as documents. */
function documentsOf(ledger, db) {
  const reviews = Map.groupBy(
    Object.keys(db.reviewed).filter((date) => db.reviewed[date]),
    (date) => date.slice(0, 7)
  )
  const documents = Object.entries(lists).map(([kind, { name, store }]) => [
    name,
    db[kind].map((x) => ({ _id: new Types.ObjectId(), ...store(x), ledger, rev: 1 })),
  ])
  return Object.fromEntries([
    ...documents,
    [
      'reviews',
      [...reviews].map(([m, dates]) => ({ ledger, month: month(m), days: checked.store(dates), rev: 1 })),
    ],
  ])
}
const headOf = (db, fields) => ({
  _id: new Types.ObjectId(),
  settled: 1,
  ...settings.store(db),
  entries: db.rows.length,
  turnover: BigInt(db.rows.reduce((sum, row) => sum + row.amount, 0)),
  ...fields,
})

/** The first ledger of a new account. */
const start = (s, req, rule) => async (head, operation) => {
  check(!head, 'A ledger already exists.', 409)
  const db = validateLedger(rule.run(null, rule.input.parse(req.body ?? {}), { today: req.today }), req.now)
  const document = headOf(db, { owner: req.me._id, state: 'active', revision: 1 })
  const writes = [{ model: 'Ledger', name: 'insertOne', document }]
  for (const [name, documents] of Object.entries(documentsOf(document._id, db)))
    for (const document of documents) writes.push({ model: s[name].modelName, name: 'insertOne', document })
  return { whole: true, writes: [...writes, operation(null, true)] }
}

/**
 * Writes a checked backup beside the ledger in use. Nobody sees it until it is confirmed. One that was checked before
 * and never confirmed goes first, so that trying again and again does not fill the database.
 */
async function stage(s, owner, db) {
  await s.ledgers.updateMany({ owner, state: 'staged' }, { $set: { expires: new Date(0) } })
  await clean(s)
  const head = headOf(db, { owner, state: 'staged', revision: 0, expires: new Date(Date.now() + hour / 6) })
  await s.ledgers.create(head)
  for (const [name, documents] of Object.entries(documentsOf(head._id, db)))
    for (let i = 0; i < documents.length; i += 5000)
      await s[name].collection.insertMany(documents.slice(i, i + 5000), { ordered: false })
  // Another device may have begun the same in the meantime, and taken this one away before it was complete.
  if (!(await s.ledgers.exists({ _id: head._id, state: 'staged', expires: { $gt: new Date() } }))) {
    await empty(s, head._id)
    fail(409, 'IMPORT_EXPIRED', recheck)
  }
  return String(head._id)
}

/**
 * A few small writes, whatever the size of the ledgers. The old one is kept for two days. Undo goes back one step only,
 * so one that was replaced before can go.
 */
function swapLedgers(head, next, state) {
  const revision = (head?.revision ?? 0) + 1
  const expires = new Date(Date.now() + 48 * hour)
  const retire = head && {
    model: 'Ledger',
    name: 'updateOne',
    filter: { _id: head._id, state: 'active', revision: head.revision },
    update: { $set: { state: 'retired', expires } },
  }
  const activate = {
    model: 'Ledger',
    name: 'updateOne',
    filter: { _id: next, state, expires: { $gt: new Date() } },
    update: { $set: { state: 'active', revision }, $unset: { expires: 1 } },
  }
  const forget = head && {
    model: 'Ledger',
    name: 'updateMany',
    filter: { owner: head.owner, state: 'retired', _id: { $nin: [head._id, next] } },
    update: { $set: { expires: new Date(0) } },
  }
  return head ? [retire, activate, forget] : [activate]
}

const restore = (s, req) => async (head, operation) => {
  check(req.body?.confirmed === true, 'Confirm replacement before continuing.')
  const { importId } = req.params
  const staged =
    /^[0-9a-f]{24}$/.test(importId) &&
    (await s.ledgers.exists({
      _id: importId,
      owner: req.me._id,
      state: 'staged',
      expires: { $gt: new Date() },
    }))
  check(staged, recheck, 409, 'IMPORT_EXPIRED')
  const undo = head && { ledger: head._id }
  return { whole: true, undo, writes: [...swapLedgers(head, staged._id, 'staged'), operation(undo, true)] }
}

module.exports = { byProposal, byRule, commit, read, restore, stage, start, undo }
