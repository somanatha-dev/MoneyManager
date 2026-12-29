import { useEffect, useEffectEvent, useLayoutEffect, useState } from 'react'
import { clock } from '../domain/model.js'
import { serverTime } from './http.js'

function steadyOf(functions) {
  let newest = functions
  return {
    follow: (next) => void (newest = next),
    steady: Object.fromEntries(Object.keys(functions).map((name) => [name, (...args) => newest[name](...args)])),
  }
}
/**
 * The same functions on every render, so that a page is only drawn again when something it shows has changed. Each
 * does what the newest one does. They are for presses and effects, not for working out what to draw.
 */
export function useSteady(functions) {
  const [{ follow, steady }] = useState(() => steadyOf(functions))
  useLayoutEffect(() => follow(functions))
  return steady
}

const plainKeys = { n: 'add', '/': 'search', h: 'hide', t: 'theme' }

// Single keys work when nothing is being typed and no dialog is open. Alt+T and Alt+H always work.
export function useShortcuts(actions, dialogOpen) {
  const onKey = useEffectEvent((event) => {
    if (event.repeat) return
    const key = event.key.toLowerCase()
    const typing = event.target instanceof Element && event.target.closest('input, textarea, select')
    let action
    if (event.altKey) action = { t: 'theme', h: 'hide' }[key]
    else if (event.ctrlKey || event.metaKey) action = !dialogOpen && key === 'k' && 'search'
    else if (!dialogOpen && !typing) action = plainKeys[key]
    if (!action || !actions[action]) return
    event.preventDefault()
    actions[action]()
  })
  useEffect(() => {
    const listener = (event) => onKey(event)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])
}

/** Runs something that takes a moment. `message` says what went wrong, and `busy` keeps it from starting twice. */
export function useTask() {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  async function run(task) {
    if (busy) return
    setMessage('')
    setBusy(true)
    try {
      await task()
    } catch (error) {
      setMessage(error.message)
    }
    setBusy(false)
  }
  return { busy, message, setMessage, run }
}

// A message leaves by itself. One with Undo stays longer, and the clock waits for open dialogs.
export function useToast(dialogOpen) {
  const [toast, setToast] = useState(null)
  useEffect(() => {
    if (!toast || dialogOpen) return
    const timer = setTimeout(() => setToast(null), toast.undo || toast.problem ? 12000 : 5500)
    return () => clearTimeout(timer)
  }, [toast, dialogOpen])
  return [toast, setToast]
}

const readClock = () => clock(serverTime()).slice(0, 16)
/** The date and minute in India, by the server's clock. */
export function useClock() {
  const [now, tick] = useState(readClock)
  useEffect(() => {
    const look = () => tick(readClock())
    const timer = setInterval(look, 10000)
    window.addEventListener('focus', look)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', look)
    }
  }, [])
  return now
}

const minute = 60000
/** Follows what other devices do: now and then, and when this tab or the connection comes back. */
export function useNews(look) {
  const ask = useEffectEvent(() => {
    if (!document.hidden) look()
  })
  useEffect(() => {
    const listener = () => ask()
    const timer = setInterval(listener, minute / 2)
    window.addEventListener('focus', listener)
    window.addEventListener('online', listener)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', listener)
      window.removeEventListener('online', listener)
    }
  }, [])
}
