// What AI noticed in a stretch of time. The phone app uses an exact copy of this file.
import { useEffect, useEffectEvent, useRef, useState } from 'react'

/** Leafing through months should not ask about each one on the way. */
const pause = 700

/**
 * `watching` says that somebody can see them. They are then looked for, and again whenever entries changed. The
 * server decides whether that is worth asking AI. `again` is for a tap, and always gets an answer about today.
 */
export function useInsights({ chats, settings, revision, changedSince }, { from, to }, watching) {
  const [result, setResult] = useState({})
  const request = useRef(null)
  const key = from + to
  const now = result.key === key ? result : {}
  async function load(tapped) {
    request.current?.abort()
    const control = new AbortController()
    request.current = control
    const kept = (all) => (all.key === key ? all : { key })
    setResult((all) => ({ ...kept(all), problem: '', waiting: tapped || !!settings.automatic, tapped }))
    const found = await chats.insights({ from, to }, { ask: tapped, signal: control.signal })
    if (control.signal.aborted) return
    // What is on the screen stays until there is something newer.
    setResult((all) => ({ ...kept(all), ...(found.items ? found : { problem: found.problem }), waiting: false }))
  }
  const look = useEffectEvent(() => void load(false))
  useEffect(() => {
    if (!watching) return
    const timer = setTimeout(() => look(), pause)
    return () => clearTimeout(timer)
  }, [watching, key, revision])
  useEffect(() => () => request.current?.abort(), [key])
  const { items, waiting, tapped, problem } = now
  return {
    items: items || null,
    /** A tap is always answered on the screen. What happens by itself only shows while there is nothing yet. */
    waiting: !!waiting && (tapped || !items),
    problem: problem || '',
    old: !!items && changedSince(now.revision),
    again: () => void load(true),
  }
}
