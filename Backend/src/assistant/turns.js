// One chat: a question comes in once, is answered from the ledger, and is kept if the person keeps their chats.
const { Types } = require('mongoose')
const { check, fail } = require('../middlewares/access')
const { read } = require('../db/ledger')
const { createCache } = require('../ai/cache')
const { understand } = require('./understand')
const { answerTo } = require('./answer')
const { escaped, redact } = require('./redact')
const { createMemory } = require('./memory')
const { withPlaces } = require('./ranks')
const tasks = require('./tasks')
const { picture } = require('./picture')
const { chatTask, insightTask, openAnswer, insightsFrom } = require('./open')
const { say, count, inside, spanOf } = require('./parts')
const { settingsOf } = require('./settings')
const { complete } = require('./shape')
const { allowed, counted } = require('../services/allowed')

const minute = 60000
const day = 1440 * minute
const most = { conversations: 100, turns: 200, page: 20 }
/** How long the figures of an answer wait to be explained. */
const patience = 3 * minute
/** How long insights stay as they are, however often the entries change. */
const pause = 15 * minute

/** Ends when the person stops waiting: a closed page, a lost connection, or the Stop button. */
function stopped(req) {
  const control = new AbortController()
  req.res.on('close', () => req.res.writableFinished || control.abort())
  return control.signal
}
const gone = () => fail(404, 'CHAT_GONE', 'This chat is no longer here.')
/** A chat always belongs to a person and to the ledger they are using now. */
const own = (req) => ({ owner: req.me._id, ledger: req.ledger._id })
/** What a chat is about, without empty places. The database would keep those as null, which no question may have. */
const tidy = (scope) => Object.fromEntries(Object.entries(scope).filter(([, value]) => value !== undefined))
const isId = (id) => /^[0-9a-f]{24}$/.test(id || '')
/** Begins something that is waited for later. Until then nobody hears that it failed. */
function begin(work) {
  work.catch(() => {})
  return work
}

function createTurns(s, ai) {
  const once = createCache()
  const memory = createMemory(s)
  /** Figures that can still be explained. Only here, never in the database, and gone after a few minutes. */
  const waiting = new Map()
  function hold(id, facts) {
    for (const [old, { until }] of waiting) if (until < Date.now() || waiting.size > 200) waiting.delete(old)
    waiting.set(id, { ...facts, until: Date.now() + patience })
  }

  /** Names that must not leave the server: the person's own, and whoever lent them money. */
  const namesIn = (req, db) => [
    req.me.name,
    ...db.rows.filter((row) => row.type === 'borrow').map((row) => row.note),
  ]
  const open = (cats, names) =>
    cats.filter((cat) => !cat.archived && redact(cat.name, names) === cat.name).slice(0, 60)

  /**
   * Lets the AI answer a question that the rules cannot. It gets totals and no entries. It can also say that the
   * app has an answer of its own, which is better because it comes with its entries.
   */
  async function think(req, { question, scope, understood, db, asked }, signal) {
    const names = namesIn(req, db)
    const { facts, lines, times, span, rows } = picture({
      ...{ db, today: req.today, question, names },
      scope: understood.scope,
    })
    const task = chatTask(
      open(db.cats, names).map(({ name }) => name),
      asked
    )
    const input = {
      // The question comes last. What stays the same between two questions is not counted twice.
      ...{ times, figures: lines },
      earlier: await memory.recall(req, db, names),
      question: redact(question, names),
    }
    const key = [req.ledger._id, req.ledger.revision, req.today, 'chat', tasks.version, input, task.system]
    const better = (value) => tasks.understoodFrom(value, { db, scope, today: req.today })
    const usable = (value) => !!(better(value) || openAnswer(value, facts))
    const { value, problem } = await once(key, () =>
      counted(s, req, 'answers', () => ai.ask(task, input, { signal, usable }))
    )
    if (problem) return { problem }
    const understoodNow = better(value)
    if (understoodNow) return { understood: understoodNow }
    const { text: words, points, metrics, follow } = openAnswer(value, facts)
    return {
      made: {
        answer: complete({
          text: words,
          by: 'ai',
          ...(points.length ? { points } : {}),
          ...(metrics.length ? { metrics } : {}),
          ...(follow.length ? { follow } : {}),
          source: say`Written by AI. Every figure was worked out here, from ${count(rows, 'entry', 'entries')} ${inside(span)} and what you planned.`,
        }),
        // Words that were not found in the entries say nothing about where to look next.
        scope: { ...understood.scope, text: undefined, topic: 'open' },
      },
    }
  }

  /** The newest insights for each stretch of time. They last a day at most, and only as long as this process. */
  const seen = new Map()
  /**
   * Insights into one stretch of time. They are looked for by themselves, if the person allows that, and again once
   * the entries have changed, but not more often than every quarter of an hour. `ask` is for someone who tapped.
   */
  async function insights(req, { from, to, ask: tapped }) {
    const settings = settingsOf(req.me)
    if (!settings.cloud) return { problem: 'cloud' }
    const span = spanOf({ from, to }, req.today)
    const place = `${req.ledger._id} ${span.from} ${span.to}`
    const old = seen.get(place)
    const show = ({ items = null, revision }) => ({ items, revision })
    // Home and Reports ask every time they open, so what is known already is answered without reading the entries.
    if (old?.items && old.revision === req.ledger.revision) return show(old)
    if (!tapped && old?.at > Date.now() - pause) return show(old)
    const { ledger: db, meta } = await read(s, req.me._id, req.today)
    const { facts, lines, times, rows } = picture({
      ...{ db, today: req.today, names: namesIn(req, db) },
      scope: { from, to },
    })
    if (rows < 5) return { problem: 'few' }
    if (!tapped && !settings.automatic) return old ? show(old) : { items: null }
    const input = { times, figures: lines, question: 'What stands out?' }
    const usable = (value) => insightsFrom(value, facts).length > 0
    // Finished even if the page was closed in the meantime, because the next page shows the same insights.
    const { value, problem } = await once([place, meta.revision, 'insights', tasks.version, input], () =>
      counted(s, req, 'help', () => ai.ask(insightTask, input, { automatic: !tapped, usable }))
    )
    const items = value ? insightsFrom(value, facts) : []
    const news = { ...(items.length ? { items, revision: meta.revision } : old), at: Date.now() }
    seen.delete(place)
    seen.set(place, news)
    if (seen.size > 300) seen.delete(seen.keys().next().value)
    return { ...show(news), ...(problem ? { problem } : {}) }
  }

  const showProposal = ({ _id, kind, draft, state, until }) => ({
    id: String(_id),
    kind,
    draft,
    state: state === 'open' && until < new Date() ? 'expired' : state,
  })
  function showTurn(turn, proposals = new Map()) {
    const answer = turn.answer && { ...turn.answer }
    if (answer?.proposal) {
      const live = proposals.get(answer.proposal.id)
      answer.proposal = live ? showProposal(live) : { ...answer.proposal, state: 'expired' }
    }
    if (answer?.explain === 'wait' && !waiting.has(String(turn._id))) answer.explain = 'none'
    // A server that was stopped in the middle leaves a question without an answer.
    const lost = turn.state === 'running' && turn.at < Date.now() - minute
    return {
      id: String(turn._id),
      key: turn.key,
      question: turn.question,
      before: turn.before,
      state: lost ? 'failed' : turn.state,
      answer,
      revision: turn.revision,
      at: turn.at,
      ...(turn.useful == null ? {} : { useful: turn.useful }),
    }
  }
  const showChat = ({ _id, title, updated, turns, scope }) => ({
    id: String(_id),
    title,
    updated,
    turns,
    scope: scope || {},
  })

  /** The chat a question belongs to. A new one gets its name from the first question. */
  async function chatFor(req, input) {
    const now = new Date()
    if (input.conversation) {
      const chat =
        isId(input.conversation) &&
        (await s.conversations.findOne({ _id: input.conversation, ...own(req) }).lean())
      if (!chat) gone()
      check(chat.turns < most.turns, 'This chat is full. Start a new one.', 409, 'CHAT_FULL')
      return chat
    }
    const title = input.question.replace(/\s+/g, ' ').trim().slice(0, 60)
    return { _id: new Types.ObjectId(), ...own(req), title, turns: 0, updated: now, scope: {}, fresh: true }
  }
  /** Keeps a hundred chats for each ledger. The oldest go first. */
  async function trim(req) {
    const old = await s.conversations
      .find(own(req))
      .sort({ updated: -1 })
      .skip(most.conversations)
      .select('_id')
      .lean()
    if (old.length)
      await remove(
        req,
        old.map(({ _id }) => _id)
      )
  }
  async function remove(req, ids) {
    const chats = { ...own(req), ...(ids ? { _id: { $in: ids } } : {}) }
    const inside = { ...own(req), ...(ids ? { conversation: { $in: ids } } : {}) }
    // The questions go first. An answer that is still on its way then has nowhere to be written.
    await s.turns.deleteMany(inside)
    await s.proposals.deleteMany(inside)
    return (await s.conversations.deleteMany(chats)).deletedCount
  }

  /** The same question twice, from a double click or a lost connection, is answered once. */
  async function again(req, key) {
    const turn = await s.turns.findOne({ owner: req.me._id, key }).lean()
    if (!turn) return null
    check(
      String(turn.ledger) === String(req.ledger._id),
      'This question was for another ledger.',
      409,
      'KEY_REUSED'
    )
    const shown = await full(req, [turn])
    if (shown[0].state === 'running') fail(409, 'RUNNING', 'This question is still being answered.')
    check(turn.answer, 'This answer was not kept. Ask again.', 409, 'NOT_KEPT')
    const chat =
      turn.conversation && (await s.conversations.findOne({ _id: turn.conversation, ...own(req) }).lean())
    return { conversation: chat ? showChat(chat) : null, turn: shown[0], scope: chat?.scope || {} }
  }
  async function full(req, turns) {
    const ids = turns.map((turn) => turn.answer?.proposal?.id).filter(Boolean)
    const found = ids.length ? await s.proposals.find({ _id: { $in: ids }, ...own(req) }).lean() : []
    const proposals = new Map(found.map((x) => [String(x._id), x]))
    return turns.map((turn) => showTurn(turn, proposals))
  }

  async function ask(req, input) {
    const settings = settingsOf(req.me)
    const { question, key, scope } = input
    const finding = settings.history ? begin(chatFor(req, input)) : null
    const known = await again(req, key)
    if (known) return known
    check(!input.ai || settings.cloud, 'Switch on AI first.', 403, 'AI_OFF')
    const signal = stopped(req)
    const chat = await finding
    const turn = { _id: new Types.ObjectId(), ...own(req), key, state: 'running', at: new Date() }
    // Without a history only the id is written, for a day, so that nothing is answered twice.
    if (chat) Object.assign(turn, { conversation: chat._id, question, before: scope || {} })
    else turn.expires = new Date(Date.now() + day)
    try {
      await s.turns.create(turn)
    } catch (error) {
      if (error.code !== 11000) throw error
      return (await again(req, key)) || gone()
    }
    const mine = { _id: turn._id, state: 'running' }
    try {
      const reading = begin(read(s, req.me._id, req.today))
      if (chat?.fresh) {
        const { fresh: _, ...document } = chat
        await s.conversations.create({ ...document, turns: 1 })
        await trim(req)
      } else if (chat)
        await s.conversations.updateOne({ _id: chat._id }, { $inc: { turns: 1 }, $set: { updated: turn.at } })

      const { ledger: db, meta } = await reading
      let understood = understand(question, scope, db, req.today)
      if (input.ai) understood = { ...understood, sure: false, beyond: true }
      let notice = ''
      let made
      if (!understood.sure) {
        // Someone who has not switched AI on should first hear it when there is nothing to switch on.
        const { ready, reason } = settings.cloud ? { ready: true } : await ai.ready()
        const { problem, ...news } = settings.cloud
          ? await think(req, { question, scope, understood, db, asked: input.ai }, signal)
          : { problem: ready ? 'cloud' : reason }
        made = news.made
        if (news.understood) understood = news.understood
        else if (problem && understood.beyond) understood = { ...understood, topic: 'beyond', why: problem }
        else if (problem && understood.topic === 'unclear') understood = { ...understood, why: problem }
        else if (problem) notice = settings.cloud ? problem : 'rules'
      }
      if (signal.aborted) {
        await close(turn, chat, 'stopped')
        return fail(499, 'STOPPED', 'Reply stopped.')
      }
      const { answer, scope: found, facts = [] } = made || answerTo(question, understood, db, req.today)
      const next = tidy(found)
      const names = namesIn(req, db)
      // A total can carry the name of a category, and a category can be named after a person.
      const sent = withPlaces(facts).filter(({ name }) => redact(name, names) === name)
      if (sent.length > 1 && settings.cloud) {
        const [{ ready, reason }, may] = await Promise.all([ai.ready(), allowed(s, req)])
        // The figures are complete without it, so nobody has to hear about a switch or a limit below each answer.
        const mayAsk = may.switches.ai.on && may.left.help.left > 0
        answer.explain = ready && mayAsk ? 'wait' : 'none'
        if (mayAsk && !ready) notice = reason
        if (answer.explain === 'wait')
          hold(String(turn._id), {
            question: redact(question, names),
            facts: sent,
            revision: meta.revision,
            owner: String(req.me._id),
          })
      }
      if (notice) answer.notice = notice
      if (answer.proposal) answer.proposal = await propose(req, chat, answer.proposal, meta.revision)
      const done = { state: 'done', revision: meta.revision, ...(chat ? { answer } : {}) }
      const [saved] = await Promise.all([
        s.turns.updateOne(mine, { $set: done }),
        chat && s.conversations.updateOne({ _id: chat._id }, { $set: { scope: next } }),
      ])
      // Deleted in the meantime, so it must not come back.
      if (!saved.matchedCount) gone()
      if (!chat) memory.remember(req, question, answer)
      return {
        conversation: chat && showChat({ ...chat, turns: chat.turns + 1, updated: turn.at, scope: next }),
        turn: showTurn(
          { ...turn, ...done, question, before: scope || {}, answer },
          new Map(
            answer.proposal
              ? [
                  [
                    answer.proposal.id,
                    { ...answer.proposal, _id: answer.proposal.id, until: new Date(Date.now() + day) },
                  ],
                ]
              : []
          )
        ),
        scope: next,
      }
    } catch (error) {
      if (!error.public) await close(turn, chat, 'failed').catch(() => {})
      throw error
    }
  }
  /** Ends a question without an answer. A chat that has nothing else in it goes too. */
  async function close({ _id }, chat, state) {
    const empty = !chat || chat.fresh
    const change = empty
      ? {
          $set: { state, expires: new Date(Date.now() + day) },
          $unset: { conversation: 1, question: 1, before: 1 },
        }
      : { $set: { state } }
    await s.turns.updateOne({ _id, state: 'running' }, change)
    if (chat?.fresh) await s.conversations.deleteOne({ _id: chat._id })
  }
  async function propose(req, chat, { kind, draft }, revision) {
    const until = new Date(Date.now() + day)
    const document = { _id: new Types.ObjectId(), ...own(req), kind, draft, revision, state: 'open', until }
    if (chat) document.conversation = chat._id
    else document.expires = until
    await s.proposals.create(document)
    return { id: String(document._id), kind, draft, state: 'open' }
  }

  /** Adds sentences to an answer that is already there. If anything goes wrong, the answer stays as it is. */
  async function explain(req, id) {
    if (!isId(id)) gone()
    const find = () => s.turns.findOne({ _id: id, ...own(req) }).lean()
    let turn = await find()
    const held = waiting.get(id)
    // Another tab may have finished between these two lines. What it saved is there by now.
    if (turn && !held) turn = await find()
    if (!turn) gone()
    const none = (notice) => ({ explain: 'none', ...(notice ? { notice } : {}) })
    if (turn.answer?.explain === 'done') return { explain: 'done', points: turn.answer.points }
    if (!held || held.owner !== String(req.me._id) || held.until < Date.now()) return none()
    if (!settingsOf(req.me).cloud) return none('off')
    if (held.revision !== req.ledger.revision) return none('changed')
    const signal = stopped(req)
    held.asked ??= explained(req, held, signal)
    const result = await held.asked
    const set = {
      'answer.explain': result.explain,
      ...(result.points ? { 'answer.points': result.points } : {}),
      ...(result.notice ? { 'answer.notice': result.notice } : {}),
    }
    // Written only if the answer is still there. A deleted chat stays deleted.
    if (turn.answer)
      await s.turns.updateOne({ _id: id, state: 'done', 'answer.explain': 'wait' }, { $set: set })
    // Only now, so that whoever asks meanwhile finds it here or there.
    waiting.delete(id)
    return result
  }
  async function explained(req, { question, facts }, signal) {
    const input = tasks.explainInput(question, facts)
    const key = [req.ledger._id, req.ledger.revision, req.today, 'explain', tasks.version, input]
    const usable = (value) => tasks.pointsFrom(value, facts).length > 0
    const { value, problem } = await once(key, () =>
      counted(s, req, 'help', () => ai.ask(tasks.explainTask, input, { signal, usable }))
    )
    // Switched off or used up since the answer, see above.
    if (['switched', 'person'].includes(problem)) return { explain: 'none' }
    return problem
      ? { explain: 'none', notice: problem }
      : { explain: 'done', points: tasks.pointsFrom(value, facts) }
  }

  // ---- The history

  const chats = async (req) =>
    (
      await s.conversations
        .find(own(req))
        .sort({ updated: -1 })
        .limit(most.conversations)
        .select('title updated turns')
        .lean()
    ).map(showChat)
  /** Chats with some words in their name or in one of their questions. */
  async function find(req, text) {
    const words = { $regex: escaped(text), $options: 'i' }
    const asked = await s.turns.distinct('conversation', { ...own(req), question: words })
    const found = await s.conversations
      .find({ ...own(req), $or: [{ title: words }, { _id: { $in: asked } }] })
      .sort({ updated: -1 })
      .limit(most.conversations)
      .select('title updated turns')
      .lean()
    return found.map(showChat)
  }
  async function chat(req, id, before) {
    const found = isId(id) && (await s.conversations.findOne({ _id: id, ...own(req) }).lean())
    if (!found) gone()
    const older = before ? { at: { $lt: before } } : {}
    const page = await s.turns
      .find({ conversation: found._id, ...own(req), ...older })
      .sort({ at: -1 })
      .limit(most.page + 1)
      .lean()
    const more = page.length > most.page
    return { conversation: showChat(found), turns: await full(req, page.slice(0, most.page).reverse()), more }
  }

  return { ask, explain, insights, chats, find, chat, remove, once, namesIn, open, own, isId, gone, stopped }
}

module.exports = { createTurns }
