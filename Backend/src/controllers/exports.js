// A report as a file: figures from the ledger, words from AI or from rules, and then Excel or PDF. Everything happens in
// memory. Nothing of it is written to a disk or kept.
const { check, send } = require('../middlewares/access')
const { byPerson, limiter } = require('../middlewares/limits')
const { createCache } = require('../ai/cache')
const { offline } = require('../ai/groq')
const { read } = require('../db/ledger')
const { makeExcel } = require('../export/excel')
const limit = require('../export/limit')
const { makePdf } = require('../export/pdf')
const { makeReport } = require('../export/report')
const { wordsFor } = require('../export/words')
const { allowed } = require('../services/allowed')
const { addOnce } = require('../services/counting')
const { whyOff } = require('../../../Frontend/src/domain/rules.js')
const { day, strict, z } = require('../services/validation')

/** Ten years are 120 months, which still fit into the tables. */
const longest = 3660 * 86400000
const bodies = {
  make: strict({
    from: day,
    to: day,
    format: z.enum(['excel', 'pdf']),
    /** Every single entry as well. The Excel file always has them. */
    entries: z.boolean().default(false),
  })
    .refine(({ from, to }) => from <= to, 'The first day has to come before the last one.')
    .refine(({ from, to }) => Date.parse(to) - Date.parse(from) <= longest, 'Choose ten years at most.'),
}
const kinds = {
  excel: { ending: 'xlsx', type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
  pdf: { ending: 'pdf', type: 'application/pdf' },
}

/** One after the other. A free server has little memory, and several large files at once could be too much for it. */
function createQueue(longestLine = 5) {
  let last = Promise.resolve()
  let waiting = 0
  return async function inLine(work) {
    check(waiting < longestLine, 'Many reports are being made right now. Try again in a minute.', 503, 'BUSY')
    waiting++
    const turn = last.then(work)
    last = turn.catch(() => {})
    try {
      return await turn
    } finally {
      waiting--
    }
  }
}

function reportFiles(r, s, config, p) {
  const ai = config.ai ?? offline
  /** For a day, so that the Excel and the PDF of the same report say the same. */
  const once = createCache({ life: 86400000 })
  const inLine = createQueue()
  const seldom = limiter({
    windowMs: 60 * 60000,
    limit: () => config.exportsPerHour ?? 12,
    keyGenerator: byPerson,
    message: 'That were many files. Try again in an hour.',
  })
  /** How many are left. While reports are off there is none, and `off` says until when. */
  async function stateOf(req, now) {
    const { used: _, ...state } = await limit.read(s, req.me._id, { most: now.most.reports })
    const { on, by, until } = now.switches.reports
    return on ? state : { ...state, left: 0, again: [], off: { by, ...(until ? { until } : {}) } }
  }
  r.get('/exports', async (req) => send(req, await stateOf(req, await allowed(s, req))))
  r.post('/exports', seldom, async (req) => {
    const { from, to, format, entries } = bodies.make.parse(req.body)
    // The file holds everything, and whoever has it needs no password for it.
    check(p.isRecent(req), 'Confirm your password to make this file.', 403, 'REAUTH')
    check(req.ledger, 'Start a ledger first.', 404, 'NO_LEDGER')
    check(to <= req.today, 'A report can only be about days that have been.')
    const may = await allowed(s, req)
    const { reports, ai: isSmart } = may.switches
    check(reports.on, whyOff('reports', reports), 403, 'SWITCHED_OFF')
    const room = limit.take(s, req.me._id, { from, to }, { most: may.most.reports })
    const { giveBack } = await room.catch((error) => {
      if (error.code === 'EXPORT_LIMIT') addOnce(s, req.today, 'reached.reports', req.me._id)
      throw error
    })
    try {
      const file = await inLine(async () => {
        const { ledger: db } = await read(s, req.me._id, req.today)
        const { me, ledger, today, now } = req
        const report = makeReport(db, { from, to, today, name: me.name, now })
        const words = await wordsFor({ ai: isSmart.on ? ai : offline, once, me, ledger, db, report, today })
        return format === 'excel' ? makeExcel(report, words) : makePdf(report, words, { entries })
      })
      const { ending, type } = kinds[format]
      const name = `moneymanager-${from}-to-${to}.${ending}`
      send(req, { name, type, file: file.toString('base64'), ...(await stateOf(req, may)) }, {}, 201)
    } catch (error) {
      await giveBack()
      throw error
    }
  })
}
module.exports = reportFiles
module.exports.bodies = bodies
module.exports.createQueue = createQueue
