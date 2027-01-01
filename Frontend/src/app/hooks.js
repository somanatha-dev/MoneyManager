import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { clock } from '../domain/model.js'
import { isPreferences, readLocal, writeLocal } from '../domain/storage.js'
import { serverTime } from './http.js'
import { applyTheme, endReveal, revealTheme } from './theme.js'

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

/**
 * Which page is open and which sheets lie on it, in step with the address and the back button of the browser. `pageOf`
 * makes a page of a name from an address, and `onBack` hears of pages that opened that way.
 */
export function usePages({ first, sheets = [], pageOf, onBack }) {
  const [page, setPage] = useState(first)
  /** Pages that were open before. They are still there, exactly as they were left. */
  const [seen, setSeen] = useState([])
  const [stack, setStack] = useState(sheets)

  function show(view) {
    setSeen((pages) => (pages.includes(page) ? pages : [...pages, page]))
    setPage(view)
  }
  function go(view) {
    // Opened from a sheet, the new page takes the sheet's place, so that Back leads to the page below it.
    history[stack.length ? 'replaceState' : 'pushState']({ page: view, depth: 0 }, '', '#' + view)
    setStack([])
    show(view)
    window.scrollTo({ top: 0 })
  }
  /** Lays a sheet on top. `sheet` is its name in the history, for a sheet that something else is shown before. */
  function push(dialog, sheet = dialog.kind) {
    history.pushState({ page, depth: stack.length + 1, sheet }, '')
    setStack((items) => [...items, dialog])
  }
  function close(count = 1) {
    const n = Math.min(stack.length, Number.isInteger(count) ? count : 1)
    if (n && history.state?.depth >= n) history.go(-n)
    setStack((list) => list.slice(0, -n))
  }

  const onPop = useEffectEvent((event) => {
    const next = pageOf(event.state?.page)
    if (next !== page) show(next)
    setStack((list) => list.slice(0, event.state?.depth || 0))
    onBack?.(next, page)
  })
  const begin = useEffectEvent(() => history.replaceState({ page, depth: 0 }, ''))
  useEffect(() => {
    begin()
    const pop = (event) => onPop(event)
    window.addEventListener('popstate', pop)
    return () => window.removeEventListener('popstate', pop)
  }, [])
  return { page, seen, stack, setStack, go, push, close }
}

/**
 * The theme and hidden amounts, which belong to this browser and not to the account. `side` is "control" for the control
 * centre, which has colours of its own. `warn` is told what went wrong.
 */
export function useDevice(warn, side = '') {
  const [kept] = useState(() => readLocal('preferences', {}, isPreferences))
  const [device, setDevice] = useState(() => ({ theme: kept.value.theme || 'light', hidden: !!kept.value.hidden }))
  // Rapid changes always build on the newest ones, even while a theme is being revealed.
  const newest = useRef(device)
  function change({ theme, hidden }) {
    if (theme === undefined && hidden === undefined) return
    const next = { theme: theme ?? newest.current.theme, hidden: hidden ?? newest.current.hidden }
    const recolour = next.theme !== newest.current.theme
    newest.current = next
    const commit = () => setDevice(newest.current)
    if (recolour) revealTheme(() => flushSync(commit))
    else {
      endReveal()
      commit()
    }
    try {
      if (kept.error) throw Error()
      writeLocal('preferences', { ...next, version: 2 })
    } catch {
      warn('Preferences will last for this session. Browser storage is unavailable.')
    }
  }
  const toggleTheme = () => change({ theme: newest.current.theme === 'dark' ? 'light' : 'dark' })
  useLayoutEffect(() => applyTheme(device.theme, side), [device.theme, side])
  return { device, change, toggleTheme, problem: kept.error }
}
