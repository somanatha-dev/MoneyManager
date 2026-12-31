const express = require('express')
const { check, send, revision, conflict } = require('../middlewares/access')
const { byPerson, limiter } = require('../middlewares/limits')
const { validateLedger } = require('../services/validation')
const { profile } = require('../services/identity')
const { rules, startLedger } = require('../services/money')
const { byRule, commit, read, restore, stage, start, undo } = require('../db/ledger')
const { summary } = require('../../../Frontend/src/domain/model.js')
const { migrateLedger } = require('../../../Frontend/src/domain/storage.js')

module.exports = function ledger(r, s, p) {
  // ---- Reading

  /** What is new since the mark a device sends, or all of it. Most of the time that is nothing. */
  async function news(req) {
    const { ledger } = req
    if (!ledger) return null
    const mark = String(req.query.since)
    const [id, rev] = mark.split('.')
    if (id === String(ledger._id) && Number(rev) === ledger.revision)
      return { meta: { revision: ledger.revision, mark } }
    return read(s, req.me._id, req.today, mark)
  }
  /**
   * Everything an app needs to start: who is signed in, their ledger if there is one, and the Home page settings. An app
   * that hears of the account that runs MoneyManager opens the control centre instead.
   */
  r.get('/bootstrap', async (req) => {
    const { meta, ...found } = (await news(req)) || { meta: { revision: 0 }, ledger: null }
    send(req, { me: profile(req.me), preferences: req.me.prefs || {}, ...found }, meta)
  })
  // From here on everything is about money, also in the files that follow in ../app.js.
  r.use(p.money)
  r.get('/ledger/changes', async (req) => {
    const found = await news(req)
    check(found, 'Start a ledger first.', 404, 'NO_LEDGER')
    const { meta, ...changes } = found
    send(req, changes, meta)
  })
  r.get('/backups/export', async (req) => {
    const found = req.ledger && (await read(s, req.me._id, req.today))
    check(found, 'Start a ledger first.', 404, 'NO_LEDGER')
    req.res
      .attachment('moneymanager-' + req.today + '.json')
      .json({ app: 'MoneyManager', saved: req.today, ledger: found.ledger })
  })

  // ---- Changing

  const change = (make, status) => async (req) => {
    const { meta, ...news } = await commit(s, req, make(req))
    send(req, news, meta, status)
  }
  r.post(
    '/ledger',
    change((req) => start(s, req, startLedger), 201)
  )
  for (const [route, rule] of Object.entries(rules)) {
    const [method, path] = route.split(' ')
    r[method](
      path,
      change((req) => byRule(s, req, rule))
    )
  }
  r.post(
    '/operations/:operation/undo',
    change((req) => undo(s, req))
  )

  // ---- Restoring a backup

  // Checking a backup is the most work anyone can ask for.
  const seldom = limiter({ windowMs: 15 * 60000, limit: 20, keyGenerator: byPerson })
  function recent(req, res, next) {
    check(p.isRecent(req), 'Sign in again before restoring a backup.', 403, 'REAUTH')
    next()
  }
  // Room for a backup of the largest ledger.
  const large = express.json({ limit: '40mb' })
  r.post('/imports/validate', recent, seldom, large, async (req) => {
    if (revision(req) !== (req.ledger?.revision ?? 0)) conflict()
    const input = req.body?.ledger ?? req.body
    check(input && (input.version == null || [1, 2].includes(input.version)), 'Unsupported backup version.')
    const db = validateLedger(migrateLedger(input), req.now)
    const { cash, debt, expense } = summary(db, db.start, req.today)
    send(req, {
      importId: await stage(s, req.me._id, db),
      start: db.start,
      entries: db.rows.length,
      bills: db.bills.length,
      cash,
      debt,
      expense,
    })
  })
  r.post(
    '/imports/:importId/commit',
    change((req) => restore(s, req), 201)
  )
}
