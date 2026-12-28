import { useState, useRef, useEffect } from 'react'
import { uid } from '../../domain/model.js'
import { respond } from './answers.js'

// `question` is one typed elsewhere. The chat sends it as soon as it opens.
function blank(context = null, question = '') {
  return { id: uid(), title: context?.title || 'New chat', draft: '', messages: [], topic: {}, context, question }
}

export function useChats(db, active, question) {
  const [history, set] = useState(() => [blank(null, question)])
  const thread = history[0]
  const [busy, run] = useState(null)
  const running = useRef(null)
  const timers = useRef([])
  function update(id, fn) {
    set((all) => all.map((t) => (t.id === id ? fn(t) : t)))
  }
  function patch(data) {
    update(thread.id, (t) => ({ ...t, ...data }))
  }
  function cancel() {
    timers.current.forEach(clearTimeout)
    timers.current = []
    running.current = null
  }
  function stop() {
    const job = running.current
    if (!job) return
    cancel()
    run(null)
    update(job.chat, (t) => ({
      ...t,
      messages: t.messages.map((m) => (m.id === job.id ? { ...m, status: 'stopped' } : m)),
    }))
  }
  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout)
      running.current = null
    },
    []
  )
  useEffect(() => {
    if (!active && busy) {
      const id = setTimeout(stop, 0)
      return () => clearTimeout(id)
    }
  })
  function send(text, retry) {
    const input = text.trim()
    if (!active || !input || running.current) return
    const id = retry?.id || uid(),
      chat = thread.id
    if (db.confirmed?.includes(id)) return
    const local = retry || { input, id, context: thread.context, topic: thread.topic }
    const message = { ...local, answer: null, status: 'checking', visible: '' }
    const job = { chat, id }
    running.current = job
    run(job)
    patch({
      question: '',
      draft: retry ? thread.draft : '',
      title: thread.messages.length || thread.title !== 'New chat' ? thread.title : input.slice(0, 58),
      messages: retry
        ? thread.messages.map((m) => (m.id === id ? message : m))
        : [...thread.messages, message],
    })
    const change = (values, topic) =>
      update(chat, (t) => ({
        ...t,
        topic: topic || t.topic,
        messages: t.messages.map((m) => (m.id === id ? { ...m, ...values } : m)),
      }))
    let result
    try {
      result = respond(
        db,
        retry?.answer?.error ? 'monthly review' : input,
        local.topic,
        local.context,
        db.goals
      )
      if (
        typeof result.text !== 'string' ||
        (result.metrics && !result.metrics.every((m) => Number.isSafeInteger(m.value)))
      )
        throw Error()
    } catch {
      result = { text: 'Could not prepare this sample. Retry or ask for a monthly review.', error: true }
    }
    const parts = result.text.split(' '),
      steps =
        matchMedia('(prefers-reduced-motion: reduce)').matches || result.error
          ? 1
          : Math.min(10, parts.length)
    for (let i = 1; i <= steps; i++)
      timers.current.push(
        setTimeout(
          () => {
            if (running.current !== job) return
            if (i === steps) {
              change(
                { answer: result, status: result.error ? 'error' : 'done' },
                retry ? null : result.topic
              )
              running.current = null
              run(null)
            } else
              change({
                status: 'writing',
                visible: parts.slice(0, Math.ceil((i * parts.length) / steps)).join(' '),
              })
          },
          420 + i * 65
        )
      )
  }
  function create(context, question) {
    stop()
    set((all) => [blank(context, question), ...all.filter((t) => t.messages.length || t.draft || t.context)])
  }
  function select(id) {
    stop()
    set((all) => [all.find((t) => t.id === id), ...all.filter((t) => t.id !== id)])
  }
  function remove(id) {
    stop()
    set((all) => (all.length === 1 ? [blank()] : all.filter((t) => t.id !== id)))
  }
  function clear() {
    stop()
    set([blank()])
  }
  return {
    busy,
    history,
    thread,
    send,
    create,
    select,
    stop,
    patch,
    remove,
    clear,
    rename: (id, title) => update(id, (t) => ({ ...t, title })),
  }
}
