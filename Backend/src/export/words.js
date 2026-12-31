// What a report says in sentences. AI writes them from the totals if the person allows that. Otherwise the rules below do,
// and then nothing in the report says that AI was at work.
const { say, rupees } = require('../../../Frontend/src/domain/evidence.js')
const { label, lastDay } = require('../../../Frontend/src/domain/model.js')
const { share } = require('../assistant/habits')
const { reportFrom, reportTask } = require('../assistant/open')
const { picture } = require('../assistant/picture')
const { settingsOf } = require('../assistant/settings')
const { version } = require('../assistant/tasks')

/** The largest, by one of its figures. */
const top = (list, name) => list.reduce((a, b) => (b[name] > a[name] ? b : a))

/** Sentences by fixed rules. Every one is only there if its figures are. */
function byRules({ key, before, months, categories, priorities, count }) {
  const { earned, spent, kept, keptShare, bills, invested, debt } = key
  if (!count)
    return { by: 'rules', opening: [say`Nothing is recorded for this time.`], findings: [], ideas: [] }
  const opening = []
  if (!earned) opening.push(say`${rupees(spent)} was spent. No income is recorded for this time.`)
  else if (kept < 0)
    opening.push(
      say`${rupees(earned)} came in and ${rupees(spent)} was spent, which is ${rupees(-kept)} more than came in.`
    )
  else
    opening.push(
      say`${rupees(earned)} came in and ${rupees(spent)} was spent. ${rupees(kept)} was kept, which is ${String(keptShare)}% of the income.`
    )
  const findings = []
  const gap = before && spent - before.spent
  if (gap && before.spent)
    findings.push(
      say`Spending was ${rupees(Math.abs(gap))} ${gap > 0 ? 'higher' : 'lower'} than in the time before, ${before.name}.`
    )
  const [first] = categories
  if (first?.amount)
    findings.push(
      say`Most went to ${first.name}: ${rupees(first.amount)}, or ${String(first.share)}% of all spending.`
    )
  const moved = categories.filter((cat) => cat.change)
  if (moved.length) {
    const most = moved.reduce((a, b) => (Math.abs(b.change) > Math.abs(a.change) ? b : a))
    findings.push(
      say`${most.name} changed the most: ${rupees(Math.abs(most.change))} ${most.change > 0 ? 'more' : 'less'} than before.`
    )
  }
  const full = months.filter((month) => month.spent)
  if (full.length > 2) {
    const most = top(full, 'spent')
    findings.push(say`The most expensive month was ${most.name}, with ${rupees(most.spent)}.`)
  }
  if (debt > 0) findings.push(say`On the last day, ${rupees(debt)} of borrowed money was still owed.`)
  if (bills)
    findings.push(say`Bills took ${rupees(bills)}, which is ${String(share(bills, spent))}% of all spending.`)
  const avoidable = priorities[2]
  if (avoidable.amount)
    findings.push(
      say`${rupees(avoidable.amount)} was marked as unnecessary, ${String(avoidable.share)}% of all spending.`
    )
  if (invested)
    findings.push(say`${rupees(invested)} was moved to investments. That does not count as spending.`)
  return { by: 'rules', opening, findings: findings.slice(0, 7), ideas: [] }
}

/**
 * Marks what is the first or the last of its kind, and says it in words. The AI gets these words, and nothing else may be
 * called "the most" or "the cheapest". `kind` keeps months from being compared with categories.
 */
function rank(facts, { months, categories, priorities, span }) {
  const lines = []
  const mark = (kind, ids, best, say, place = 'first') => {
    for (const id of ids) Object.assign(facts.find((fact) => fact.id === id) ?? {}, { kind })
    for (const id of [best, best + 'Share'])
      Object.assign(facts.find((fact) => fact.id === id) ?? {}, { kind, rank: place })
    if (facts.some((fact) => fact.id === best)) lines.push(`${say}: ${best}`)
  }
  const ids = (test) => facts.map(({ id }) => id).filter((id) => test.test(id))
  const spent = months.map((month, i) => ({ ...month, id: 'm' + (i + 1) }))
  if (facts.some(({ id }) => id === 'm3')) {
    const dear = top(spent, 'spent')
    mark('month', ids(/^m\d+$/), dear.id, `The most expensive month, ${label(dear.month, { month: 'long' })}`)
    // A month that has only begun is always cheap, and that says nothing.
    const whole = spent.filter(({ month }) => month + '-01' >= span.from && lastDay(month) <= span.to)
    const cheap = whole.length > 1 && whole.reduce((a, b) => (b.spent < a.spent ? b : a))
    if (cheap && cheap.id !== dear.id)
      mark(
        'month',
        [],
        cheap.id,
        `The cheapest whole month, ${label(cheap.month, { month: 'long' })}`,
        'last'
      )
  }
  const idOf = (name, more = '') =>
    facts.find((fact) => /^c\d+$/.test(fact.id) && fact.name === name + ', now')?.id + more
  const [first] = categories
  if (first?.amount)
    mark('category', ids(/^c\d+(?:Share)?$/), idOf(first.name), `The largest category, ${first.name}`)
  for (const [list, words] of [
    [categories.filter(({ change }) => change > 0), 'The largest rise against before'],
    [categories.filter(({ change }) => change < 0), 'The largest fall against before'],
  ]) {
    if (!list.length) continue
    const most = list.reduce((a, b) => (Math.abs(b.change) > Math.abs(a.change) ? b : a))
    mark('change', ids(/^c\d+Change$/), idOf(most.name, 'Change'), `${words}, ${most.name}`)
  }
  const level = top(priorities, 'amount')
  if (level.amount)
    mark(
      'level',
      ids(/^level[A-Z][a-z]+(?:Share)?$/),
      'level' + level.name,
      `Mostly ${level.name.toLowerCase()}`
    )
  mark('purchase', ['largest'], 'largest', 'The largest single purchase')
  return lines
}

/** Cash and debt on the last day and the months, for the AI. A year has twelve lines, and more than that would say less. */
function moreFigures({ months, key }) {
  const facts = []
  const lines = []
  for (const [id, name, amount, subject] of [
    ['cash', 'Cash on the last day', key.cash, 'cash'],
    ['owed', 'Borrowed money that is still owed on the last day', key.debt],
  ])
    if (amount > 0) {
      facts.push({ id, name, amount, ...(subject ? { subject } : {}) })
      lines.push(`${name}: ${id}=${Math.round(amount / 100)}`)
    }
  if (months.length < 2 || months.length > 12) return { facts, lines }
  const byMonth = months.map(({ month, spent, kept }, i) => {
    const name = label(month, { month: 'long' })
    const [a, b] = [`m${i + 1}`, `m${i + 1}Kept`]
    const about = { subject: name.toLowerCase(), when: undefined }
    facts.push({ id: a, name: `${name}, spent`, amount: spent, ...about })
    if (kept >= 0) facts.push({ id: b, name: `${name}, kept`, amount: kept, ...about })
    const rupeesOf = (amount) => Math.round(amount / 100)
    return `${name}: ${a}=${rupeesOf(spent)} spent${kept >= 0 ? `; ${b}=${rupeesOf(kept)} income less spending` : ''}`
  })
  return { facts, lines: [...lines, ...byMonth] }
}

/**
 * The words for one report. `once` remembers what AI wrote as long as nothing changes, so that Excel and PDF say the
 * same. Without AI, or when it is busy or writes nothing that can be checked, the rules speak.
 */
async function wordsFor({ ai, once, me, ledger, db, report, today }) {
  const rules = byRules(report)
  const settings = settingsOf(me)
  // Five entries say too little to find anything in them.
  if (!settings.on || !settings.cloud || report.count < 5) return rules
  const names = [me.name, ...db.rows.filter((row) => row.type === 'borrow').map((row) => row.note)]
  const { before } = report
  const about = picture({
    ...{ db, today, names, scope: { ...report.span } },
    report: { before: before && { from: before.from, to: before.to, period: before.name } },
  })
  const more = moreFigures(report)
  const facts = [...about.facts, ...more.facts]
  const ranks = rank(facts, report)
  const input = {
    times: { now: report.title.replace(', so far', ''), before: before?.name ?? 'nothing recorded' },
    figures: [...about.lines, ...more.lines],
    ranks,
    question: 'What does this report have to say?',
  }
  const usable = (value) => !!reportFrom(value, facts)
  const key = [ledger._id, ledger.revision, 'report', version, reportTask.system, input]
  const { value } = await once(key, () => ai.ask(reportTask, input, { usable })).catch(() => ({}))
  const written = value && reportFrom(value, facts)
  return written ? { by: 'ai', ...written } : rules
}

module.exports = { byRules, moreFigures, rank, wordsFor }
