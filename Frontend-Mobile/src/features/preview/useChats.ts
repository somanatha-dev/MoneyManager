import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useReducedMotion } from 'react-native-reanimated'
import { uid } from '@/domain/model.js'
import { respond } from './answers.js'
import type { ChatContext, PreviewLedger, Reply, Topic } from './types'

export type Message = {
  id: string
  input: string
  context: ChatContext | null
  topic: Topic
  answer: Reply | null
  status: 'checking' | 'writing' | 'done' | 'error' | 'stopped'
  /** The part of the answer that has been written so far. */
  visible: string
}
export type Thread = {
  id: string
  title: string
  draft: string
  messages: Message[]
  topic: Topic
  context: ChatContext | null
  /** Typed on another screen. The chat sends it as soon as it opens. */
  question: string
}

const blank = (context: ChatContext | null = null, question = ''): Thread => ({
  id: uid(),
  title: context?.title || 'New chat',
  draft: '',
  messages: [],
  topic: {},
  context,
  question,
})

const failed: Reply = { text: 'Could not prepare this sample. Retry or ask for a monthly review.', error: true }
function answerTo(db: PreviewLedger, message: Pick<Message, 'input' | 'topic' | 'context'>): Reply {
  try {
    const reply = respond(db, message.input, message.topic, message.context, db.goals)
    const sound = reply.text && (reply.metrics || []).every(({ value }) => Number.isSafeInteger(value))
    return sound ? reply : failed
  } catch {
    return failed
  }
}

/** The conversations, newest first. Answers are scripted and appear a few words at a time. */
export function useChats(db: PreviewLedger, active: boolean) {
  const reduced = useReducedMotion()
  const [history, setHistory] = useState<Thread[]>(() => [blank()])
  const [busy, setBusy] = useState(false)
  const running = useRef<{ chat: string; id: string } | null>(null)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  const thread = history[0]

  const update = (id: string, change: (thread: Thread) => Partial<Thread>) =>
    setHistory((all) => all.map((item) => (item.id === id ? { ...item, ...change(item) } : item)))
  const patch = (change: Partial<Thread>) => update(thread.id, () => change)
  const edit = (chat: string, id: string, change: Partial<Message>) =>
    update(chat, ({ messages }) => ({
      messages: messages.map((message) => (message.id === id ? { ...message, ...change } : message)),
    }))

  function stop() {
    const job = running.current
    if (!job) return
    timers.current.forEach(clearTimeout)
    timers.current = []
    running.current = null
    setBusy(false)
    edit(job.chat, job.id, { status: 'stopped' })
  }
  const leave = useEffectEvent(() => stop())
  useEffect(() => {
    if (active || !busy) return
    const timer = setTimeout(() => leave(), 0)
    return () => clearTimeout(timer)
  }, [active, busy])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  function send(text: string, retry?: Message) {
    const input = text.trim()
    if (!active || !input || running.current) return
    const id = retry?.id || uid()
    if (db.confirmed?.includes(id)) return
    const asked = retry || { input, context: thread.context, topic: thread.topic }
    const message: Message = { ...asked, id, input, answer: null, status: 'checking', visible: '' }
    const job = { chat: thread.id, id }
    running.current = job
    setBusy(true)
    patch({
      question: '',
      draft: retry ? thread.draft : '',
      title: thread.messages.length || thread.title !== 'New chat' ? thread.title : input.slice(0, 58),
      messages: retry
        ? thread.messages.map((item) => (item.id === id ? message : item))
        : [...thread.messages, message],
    })

    const reply = answerTo(db, retry?.answer?.error ? { ...message, input: 'monthly review' } : message)
    const words = reply.text.split(' ')
    const steps = reduced || reply.error ? 1 : Math.min(10, words.length)
    const write = (step: number) => {
      if (running.current !== job) return
      if (step < steps) {
        const visible = words.slice(0, Math.ceil((step * words.length) / steps)).join(' ')
        return edit(job.chat, id, { status: 'writing', visible })
      }
      edit(job.chat, id, { answer: reply, status: reply.error ? 'error' : 'done' })
      if (reply.topic && !retry) update(job.chat, () => ({ topic: reply.topic }))
      running.current = null
      setBusy(false)
    }
    timers.current = Array.from({ length: steps }, (_, i) => setTimeout(() => write(i + 1), 420 + (i + 1) * 65))
  }

  return {
    busy,
    history,
    thread,
    send,
    stop,
    patch,
    create(context: ChatContext | null = null, question = '') {
      stop()
      setHistory((all) => [
        blank(context, question),
        ...all.filter((item) => item.messages.length || item.draft || item.context),
      ])
    },
    select(id: string) {
      stop()
      setHistory((all) => [...all.filter((item) => item.id === id), ...all.filter((item) => item.id !== id)])
    },
    remove(id: string) {
      stop()
      setHistory((all) => (all.length === 1 ? [blank()] : all.filter((item) => item.id !== id)))
    },
    clear() {
      stop()
      setHistory([blank()])
    },
    rename: (id: string, title: string) => update(id, () => ({ title })),
  }
}
export type Chats = ReturnType<typeof useChats>
