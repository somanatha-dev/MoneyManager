const { check, send } = require('../middlewares/access')
const { byPerson, limiter } = require('../middlewares/limits')
const { z, strict, text, day } = require('../services/validation')
const { proposed } = require('../services/money')
const { allowed: allowedFor, counted } = require('../services/allowed')
const { byProposal, commit } = require('../db/ledger')
const { scope } = require('../assistant/shape')
const { names, terms, settingsOf } = require('../assistant/settings')
const { createTurns } = require('../assistant/turns')
const { redact } = require('../assistant/redact')
const { offline } = require('../ai/groq')
const { hintFor } = require('../ai/settings')
const { nameTask, readTask, copied, version } = require('../assistant/tasks')
const { isSuper } = require('../../../Frontend/src/domain/people.js')
const { readEntries, readBills } = require('../../../Frontend/src/domain/describe.js')

const typed = (most) => text().trim().min(1).max(most)
const bodies = {
  settings: strict(Object.fromEntries(names.map((name) => [name, z.boolean()])))
    .partial()
    .refine((input) => Object.keys(input).length, 'Nothing to change.'),
  turn: strict({
    /** Chosen by the device, once for each question. */
    key: z.string().regex(/^[a-zA-Z0-9_-]{12,100}$/),
    question: typed(600),
    conversation: z.string().length(24).optional(),
    scope: scope.optional(),
    /** For someone who wants an answer written by AI, also where the app has one of its own. */
    ai: z.literal(true).optional(),
  }),
  rename: strict({ title: typed(80) }),
  search: strict({ text: typed(100) }),
  feedback: strict({ useful: z.boolean().nullable() }),
  /** `ask` is for someone who tapped. Without it the server decides whether it is time to look again. */
  insights: strict({ from: day, to: day, ask: z.boolean().default(false) }).refine(
    ({ from, to }) => from <= to,
    'The first day has to come before the last one.'
  ),
  category: strict({ text: typed(100), automatic: z.boolean().default(false) }),
  icon: strict({ name: typed(80), automatic: z.boolean().default(false) }),
  read: strict({ text: typed(1000), kind: z.enum(['entries', 'bills']) }),
}
/** Names what an observation is about, such as "repeat:gym" or "gap:2026-12-29". */
const dismissal = z.string().regex(/^[\p{L}\p{M}\p{N}:_-]{1,120}$/u)

function assistant(r, s, config) {
  const ai = config.ai ?? offline
  const turns = createTurns(s, ai)
  const { own, isId, gone } = turns
  const often = limiter({
    windowMs: 60000,
    limit: () => config.questionsPerMinute ?? 30,
    standardHeaders: true,
    keyGenerator: byPerson,
    message: 'That is a lot of questions. Try again in a minute.',
  })
  const needsLedger = (req, res, next) => {
    check(req.ledger, 'Start a ledger first.', 404, 'NO_LEDGER')
    next()
  }
  const switchedOn = (req, res, next) => {
    check(settingsOf(req.me).on, 'The assistant is switched off.', 403, 'ASSISTANT_OFF')
    next()
  }
  /** Whether AI could be used at all, and how much of it is left. Asking this never contacts Groq. */
  async function show(req, user = req.me) {
    const [{ ready, reason }, now] = await Promise.all([ai.ready(), allowedFor(s, req)])
    const { on, by, until } = now.switches.ai
    const cloud = on
      ? { ready, reason, ...(!ready && isSuper(user) && hintFor(reason) ? { hint: hintFor(reason) } : {}) }
      : { ready: false, reason: 'switched', by, ...(until ? { until } : {}) }
    return { settings: settingsOf(user), cloud, left: now.left }
  }

  r.get('/assistant', async (req) => {
    const [state, dismissed] = await Promise.all([
      show(req),
      req.ledger ? s.dismissals.find(own(req)).select('key').lean() : [],
    ])
    send(req, { ...state, dismissed: dismissed.map(({ key }) => key) })
  })
  r.patch('/assistant/settings', async (req) => {
    const input = bodies.settings.parse(req.body)
    const patch = Object.fromEntries(
      Object.entries(input).map(([name, value]) => ['assistant.' + name, value])
    )
    // The text to agree to says that AI also helps by itself. That has a switch of its own.
    if (input.cloud)
      Object.assign(patch, {
        'assistant.agreed': new Date(),
        'assistant.terms': terms,
        'assistant.automatic': input.automatic ?? true,
      })
    const user = await s.users
      .findByIdAndUpdate(req.me._id, { $set: patch }, { returnDocument: 'after' })
      .lean()
    send(req, await show(req, user))
  })

  r.use('/assistant', needsLedger)

  // ---- Asking

  r.post('/assistant/turns', switchedOn, often, async (req) =>
    send(req, await turns.ask(req, bodies.turn.parse(req.body)))
  )
  r.post('/assistant/turns/:id/explanation', switchedOn, often, async (req) =>
    send(req, await turns.explain(req, req.params.id))
  )
  r.post('/assistant/insights', switchedOn, often, async (req) =>
    send(req, await turns.insights(req, bodies.insights.parse(req.body)))
  )
  r.put('/assistant/turns/:id/feedback', async (req) => {
    const { useful } = bodies.feedback.parse(req.body)
    const change = useful == null ? { $unset: { useful: 1 } } : { $set: { useful } }
    if (
      !isId(req.params.id) ||
      !(await s.turns.updateOne({ _id: req.params.id, ...own(req) }, change)).matchedCount
    )
      gone()
    send(req, { useful })
  })

  // ---- The history

  r.get('/assistant/conversations', async (req) => send(req, { conversations: await turns.chats(req) }))
  // What someone looks for stays out of the address, because addresses end up in logs.
  r.post('/assistant/conversations/search', async (req) =>
    send(req, { conversations: await turns.find(req, bodies.search.parse(req.body).text) })
  )
  r.delete('/assistant/conversations', async (req) => send(req, { deleted: await turns.remove(req) }))
  r.get('/assistant/conversations/:id', async (req) => {
    const before = z.iso.datetime().optional().parse(req.query.before)
    send(req, await turns.chat(req, req.params.id, before && new Date(before)))
  })
  r.patch('/assistant/conversations/:id', async (req) => {
    const { title } = bodies.rename.parse(req.body)
    const { id } = req.params
    if (
      !isId(id) ||
      !(await s.conversations.updateOne({ _id: id, ...own(req) }, { $set: { title } })).matchedCount
    )
      gone()
    send(req, { id, title })
  })
  r.delete('/assistant/conversations/:id', async (req) => {
    if (!isId(req.params.id) || !(await turns.remove(req, [req.params.id]))) gone()
    send(req, { deleted: 1 })
  })

  // ---- Changes to check

  const proposalOf = async (req) => {
    const found =
      isId(req.params.id) && (await s.proposals.findOne({ _id: req.params.id, ...own(req) }).lean())
    check(found, 'This is no longer here. Ask again.', 404, 'PROPOSAL_GONE')
    return found
  }
  /** Saved like every other change, with the revision the person saw and a key of its own. */
  r.post('/assistant/proposals/:id/confirm', async (req) => {
    const found = await proposalOf(req)
    const { meta, ...news } = await commit(s, req, byProposal(s, req, proposed[found.kind], found))
    send(req, news, meta)
  })
  r.post('/assistant/proposals/:id/cancel', async (req) => {
    const { _id } = await proposalOf(req)
    const done = await s.proposals.updateOne({ _id, state: 'open' }, { $set: { state: 'cancelled' } })
    check(done.matchedCount, 'This was already saved or cancelled.', 409, 'PROPOSAL_USED')
    send(req, { state: 'cancelled' })
  })

  // ---- Observations that should not come back

  r.put('/assistant/dismissals/:key', async (req) => {
    const key = dismissal.parse(req.params.key)
    await s.dismissals.updateOne({ ...own(req), key }, { $setOnInsert: { at: new Date() } }, { upsert: true })
    send(req, { key })
  })
  r.delete('/assistant/dismissals/:key', async (req) => {
    await s.dismissals.deleteOne({ ...own(req), key: dismissal.parse(req.params.key) })
    send(req, { ok: true })
  })

  // ---- Small jobs for the smaller model

  /** Someone's categories, and the names that must not leave the server. */
  async function around(req) {
    const [cats, loans] = await Promise.all([
      s.categories.find({ ledger: req.ledger._id }).lean(),
      s.entries.find({ ledger: req.ledger._id, type: 'borrow' }).select('note').lean(),
    ])
    const personal = [req.me.name, ...loans.map(({ note }) => note)]
    return { cats, personal, open: turns.open(cats, personal) }
  }
  const allowed = (req, name) => {
    const settings = settingsOf(req.me)
    check(settings.on && settings.suggest, 'Suggestions are switched off.', 403, 'ASSISTANT_OFF')
    return settings[name]
  }
  /** What a few words are about: one of someone's categories, and the icon that fits. Asked once for both. */
  async function named(req, words, automatic) {
    if (!allowed(req, automatic ? 'automatic' : 'cloud')) return { problem: 'off' }
    const { open, personal } = await around(req)
    const task = nameTask(open.map(({ name }) => name))
    const input = { words: redact(words, personal) }
    // A new category starts with a capital letter, and is still the same word. Whoever asked first can leave, because
    // the other question waits for the same answer.
    const key = [req.ledger._id, 'name', version, words.toLowerCase(), task.answer.shape.category.options]
    const { value, problem } = await turns.once(key, () =>
      counted(s, req, 'help', () => ai.ask(task, input, { automatic }))
    )
    return { problem, icon: value?.icon, cat: open.find(({ name }) => name === value?.category)?.id }
  }
  r.post('/assistant/category', often, async (req) => {
    const { text, automatic } = bodies.category.parse(req.body)
    const { cat = null, problem } = await named(req, text, automatic)
    send(req, { cat, ...(problem ? { problem } : {}) })
  })
  r.post('/assistant/icon', often, async (req) => {
    const { name, automatic } = bodies.icon.parse(req.body)
    const { icon, problem } = await named(req, name, automatic)
    // "tag" is what every category has when nothing fits, so it is not a suggestion.
    send(req, { icon: icon && icon !== 'tag' ? icon : null, ...(problem ? { problem } : {}) })
  })
  r.post('/assistant/read', often, async (req) => {
    const { text, kind } = bodies.read.parse(req.body)
    if (!allowed(req, 'cloud')) return send(req, { items: [], problem: 'off' })
    const { cats, open, personal } = await around(req)
    const task = readTask(kind, kind === 'entries' ? open.map(({ name }) => name) : [])
    const sent = redact(text, personal)
    const key = [req.ledger._id, kind, version, sent, req.today, open.map(({ name }) => name)]
    const { value, problem } = await turns.once(key, () =>
      counted(s, req, 'help', () => ai.ask(task, { text: sent }, { signal: turns.stopped(req) }))
    )
    if (problem) return send(req, { items: [], problem })
    const db = { cats, rows: [], bills: [], hints: [] }
    const items = value.items.flatMap((item) => {
      const { amount, when } = copied(sent, item)
      const price = amount ? `₹${amount / 100} ` : ''
      if (kind === 'entries') {
        if (!amount) return []
        const [row] = readEntries(`${price}${item.what.replace(/[\d₹,;&\n]+/g, ' ')} ${when}`, db, req.today)
        const cat = open.find(({ name }) => name === item.category)
        const { key: id, ...rest } = { ...row, type: item.type }
        if (item.type !== 'expense') Object.assign(rest, { cat: '', level: '', source: '' })
        else if (!rest.cat && cat)
          Object.assign(rest, { cat: cat.id, level: cat.level, source: 'Suggested by AI' })
        return [{ ...rest, id }]
      }
      const often = item.months < 0 ? '' : item.months === 0 ? 'once' : `every ${item.months} months`
      const [bill] = readBills(
        `${item.about ? 'about ' : ''}${price}${item.name.replace(/[\d₹,;&\n]+/g, ' ')} ${often || 'monthly'} ${when}`,
        db,
        req.today
      )
      if (!bill) return []
      const { changes, status, group, ...b } = bill
      return [{ ...b, unsaid: [...(often ? [] : ['interval']), ...b.unsaid] }]
    })
    send(req, { items })
  })
}

module.exports = assistant
module.exports.bodies = bodies
