// Talks to the assistant on the server and holds the chat that is open. The server works out every answer.
// The phone app uses an exact copy of this file, so nothing here knows about a browser.
import { useEffect, useRef, useState } from 'react'
import { uid } from '../../domain/model.js'

/** The server answers within ten seconds. The rest is for a slow connection. */
const patience = 30000
const begin = (more) => ({
  id: uid(),
  /** Given by the server with the first answer, if chats are kept. */
  conversation: null,
  title: 'New chat',
  draft: '',
  messages: [],
  scope: {},
  /** Typed on another screen. The chat asks it as soon as it opens. */
  question: '',
  /** Whether the server has earlier questions of this chat. */
  more: false,
  loading: false,
  problem: '',
  ...more,
})
/** A question and its answer as the server keeps them. Only a new answer can still wait for an explanation. */
function shown(turn, fresh) {
  const { id, key, question, before, state, answer, revision, useful, at } = turn
  const waits = answer?.explain === 'wait' && !fresh
  return {
    ...{ key, turn: id, input: question, before: before || {}, revision, useful, at },
    status: state === 'done' && answer ? 'done' : state === 'stopped' ? 'stopped' : 'error',
    answer: waits ? { ...answer, explain: 'none' } : answer,
    problem: state === 'running' ? 'This question is still being answered.' : '',
    reuse: state === 'running',
  }
}

/**
 * `http` answers with `{ data }` or throws an error with `status` and `code`. `who` is the account it asks for,
 * `ready` says that there is a ledger, `online` that the server can be reached, `closed` that amounts are covered,
 * and `report` shows a problem. Without `http` the assistant does nothing.
 */
export function useAssistant({ http, who, ready, online = true, closed, report }) {
  const [owner, setOwner] = useState(who)
  const [info, setInfo] = useState(null)
  const [thread, setThread] = useState(() => begin())
  const [chats, setChats] = useState(null)
  const [busy, setBusy] = useState(false)
  const running = useRef(null)
  const explaining = useRef(new Set())
  const drafts = useRef(new Map())
  const on = !!info?.settings.on
  const active = !!http && ready && on && !closed
  // Someone else signed in on this device. Nothing of the last person may stay.
  if (owner !== who) {
    setOwner(who)
    setInfo(null)
    setChats(null)
    setThread(begin())
  }

  useEffect(() => {
    if (!http || !ready || !online) return
    const control = new AbortController()
    http.get('/assistant', { signal: control.signal }).then(
      ({ data }) => setInfo(data),
      () => {} // The app works without an assistant. The settings offer to try again.
    )
    return () => control.abort()
  }, [http, who, ready, online])
  useEffect(() => {
    const kept = drafts.current
    return () => kept.clear()
  }, [who])
  // Nothing that is still on its way may arrive after amounts are covered or the assistant is switched off.
  useEffect(() => {
    if (!active) return
    const waiting = explaining.current
    return () => {
      running.current?.abort()
      for (const control of waiting) control.abort()
      waiting.clear()
    }
  }, [active])

  const change = (id, next) =>
    setThread((now) => (now.id === id ? { ...now, ...(typeof next === 'function' ? next(now) : next) } : now))
  const amend = (id, key, next) =>
    change(id, ({ messages }) => ({ messages: messages.map((m) => (m.key === key ? { ...m, ...next(m) } : m)) }))

  // ---- Asking

  /**
   * `again` is a question that got no answer. It is asked once more in the same place. `ai` asks for an answer
   * written by AI, also when the app has one of its own.
   */
  async function send(text, again, before = again?.before || thread.scope, ai = again?.ai) {
    const input = text.trim().slice(0, 600)
    if (!active || !input || running.current) return
    const { id, conversation } = thread
    const control = new AbortController()
    running.current = control
    setBusy(true)
    // After a lost connection the answer may already be there. The same key finds it instead of asking twice.
    const key = again?.reuse ? again.key : uid()
    const asked = { key, input, before, status: 'checking', answer: null, ...(ai && { ai }) }
    change(id, (now) => ({
      question: '',
      problem: '',
      draft: again ? now.draft : '',
      title: now.conversation || now.messages.length ? now.title : input.slice(0, 60),
      messages: again ? now.messages.map((m) => (m.key === again.key ? asked : m)) : [...now.messages, asked],
    }))
    try {
      const body = { key, question: input, scope: before, ...(conversation && { conversation }), ...(ai && { ai }) }
      const { data } = await http.post('/assistant/turns', body, { signal: control.signal, timeout: patience })
      if (control.signal.aborted) throw new Error('stopped')
      const { turn, conversation: chat, scope } = data
      change(id, (now) => ({
        scope,
        ...(chat && { conversation: chat.id, title: chat.title }),
        messages: now.messages.map((m) => (m.key === key ? { ...shown(turn, true), input } : m)),
      }))
      setChats(null)
      if (turn.answer.explain === 'wait') explain(id, key, turn.id)
      if (turn.answer.by) refresh()
    } catch (error) {
      if (control.signal.aborted) return amend(id, key, () => ({ status: 'stopped' }))
      const { code, status, message } = error
      if (code === 'ASSISTANT_OFF') setInfo((now) => ({ ...now, settings: { ...now.settings, on: false } }))
      if (['CHAT_GONE', 'CHAT_FULL', 'KEY_REUSED'].includes(code)) change(id, { conversation: null })
      amend(id, key, () => ({ status: 'error', problem: message, reuse: !status || code === 'RUNNING' }))
    } finally {
      if (running.current === control) {
        running.current = null
        setBusy(false)
      }
    }
  }
  /** AI wrote this answer, so there is one less for today. */
  const refresh = () =>
    http.get('/assistant').then(
      ({ data }) => setInfo((now) => now && { ...now, cloud: data.cloud, left: data.left }),
      () => {} // The next answer says it anyway.
    )
  /** Adds sentences to figures that are already on the screen. It is asked for once, and never for an old answer. */
  async function explain(id, key, turn) {
    const control = new AbortController()
    explaining.current.add(control)
    let news
    try {
      const options = { signal: control.signal, timeout: patience }
      news = (await http.post(`/assistant/turns/${turn}/explanation`, {}, options)).data
    } catch {
      news = { explain: 'none', ...(!control.signal.aborted && { notice: 'network' }) }
    }
    explaining.current.delete(control)
    amend(id, key, ({ answer }) => ({ answer: answer && { ...answer, ...news } }))
  }
  function stop() {
    running.current?.abort()
  }

  // ---- Chats

  function leave() {
    stop()
    const { conversation, draft } = thread
    if (conversation) drafts.current.set(conversation, draft)
  }
  /** A new chat, with a question or a scope that comes from another screen. */
  function create(question = '', scope = {}) {
    leave()
    setThread(begin({ question, scope }))
  }
  async function select(conversation) {
    if (conversation === thread.conversation) return
    leave()
    const next = begin({ conversation, loading: true, draft: drafts.current.get(conversation) || '' })
    setThread(next)
    try {
      const { data } = await http.get('/assistant/conversations/' + conversation)
      const { title, scope } = data.conversation
      change(next.id, { title, scope, loading: false, more: data.more, messages: data.turns.map((x) => shown(x)) })
    } catch (error) {
      const gone = error.status === 404 && { conversation: null }
      change(next.id, { loading: false, problem: error.message, ...gone })
    }
  }
  async function earlier() {
    const { id, conversation, messages } = thread
    const before = messages.find((m) => m.at)?.at
    if (!before || thread.loading) return
    change(id, { loading: true })
    try {
      const { data } = await http.get('/assistant/conversations/' + conversation, { params: { before } })
      const older = data.turns.map((x) => shown(x))
      change(id, (now) => ({ loading: false, more: data.more, messages: [...older, ...now.messages] }))
    } catch (error) {
      change(id, { loading: false, problem: error.message })
    }
  }

  // Each of these says whether it worked. If not, the reason is on the screen.
  async function attempt(work) {
    try {
      report('')
      await work()
      return true
    } catch (error) {
      report(error.message)
      return false
    }
  }
  const list = () => attempt(async () => setChats((await http.get('/assistant/conversations')).data.conversations))
  async function find(text) {
    try {
      return (await http.post('/assistant/conversations/search', { text })).data.conversations
    } catch {
      return []
    }
  }
  const rename = (id, title) =>
    attempt(async () => {
      await http.patch('/assistant/conversations/' + id, { title })
      setChats((all) => all?.map((chat) => (chat.id === id ? { ...chat, title } : chat)))
      setThread((now) => (now.conversation === id ? { ...now, title } : now))
    })
  const remove = (id) =>
    attempt(async () => {
      if (thread.conversation === id) stop()
      await http.delete('/assistant/conversations/' + id)
      drafts.current.delete(id)
      setChats((all) => all?.filter((chat) => chat.id !== id))
      setThread((now) => (now.conversation === id ? begin() : now))
    })
  const clear = () =>
    attempt(async () => {
      stop()
      await http.delete('/assistant/conversations')
      drafts.current.clear()
      setChats([])
      setThread(begin())
    })
  /** Another ledger took the place of this one. Its chats are not about these entries. */
  function reset() {
    stop()
    drafts.current.clear()
    setChats(null)
    setThread(begin())
  }
  const rate = ({ key, turn }, useful) =>
    attempt(async () => {
      await http.put(`/assistant/turns/${turn}/feedback`, { useful })
      amend(thread.id, key, () => ({ useful }))
    })
  /** What became of a change that an answer prepared. */
  const mark = (proposal, state) =>
    setThread((now) => ({
      ...now,
      messages: now.messages.map((m) =>
        m.answer?.proposal?.id === proposal
          ? { ...m, answer: { ...m.answer, proposal: { ...m.answer.proposal, state } } }
          : m
      ),
    }))
  const refuse = (proposal) =>
    attempt(async () => {
      await http.post(`/assistant/proposals/${proposal}/cancel`, {})
      mark(proposal, 'cancelled')
    })

  // ---- Settings and suggestions

  const load = () => attempt(async () => setInfo((await http.get('/assistant')).data))
  async function set(patch) {
    const old = info
    setInfo({ ...info, settings: { ...info.settings, ...patch } })
    const saved = await attempt(async () => {
      const { data } = await http.patch('/assistant/settings', patch)
      setInfo((now) => ({ ...now, ...data }))
    })
    if (!saved) setInfo(old)
    return saved
  }
  async function dismiss(key, back = false) {
    const old = info
    const dismissed = back ? info.dismissed.filter((x) => x !== key) : [...info.dismissed, key]
    setInfo({ ...info, dismissed })
    const path = '/assistant/dismissals/' + encodeURIComponent(key)
    if (!(await attempt(() => (back ? http.delete(path) : http.put(path, {}))))) setInfo(old)
  }
  /** One small question for AI. It never throws, because the form it is for works without it. */
  async function small(path, body, signal) {
    try {
      return (await http.post(path, body, { signal, timeout: patience })).data
    } catch (error) {
      return { problem: signal?.aborted ? 'stopped' : error.status === 429 ? 'minute' : 'network' }
    }
  }

  return {
    ...{ info, on, active, thread, chats, busy },
    ...{ send, stop, create, select, earlier, list, find, rename, remove, clear, reset, rate, mark, refuse },
    ...{ load, set, dismiss },
    patch: (next) => change(thread.id, next),
    category: (text, { automatic = false, signal } = {}) => small('/assistant/category', { text, automatic }, signal),
    icon: (name, { automatic = false, signal } = {}) => small('/assistant/icon', { name, automatic }, signal),
    /** Without `ask` the server decides whether it is time to look again. */
    insights: ({ from, to }, { ask = false, signal } = {}) => small('/assistant/insights', { from, to, ask }, signal),
    read: (text, kind, signal) => small('/assistant/read', { text, kind }, signal),
  }
}
