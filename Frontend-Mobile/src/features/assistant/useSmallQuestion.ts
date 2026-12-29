import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useConnected } from './connected'

type Reply = { problem?: string }
type Options<T> = {
  text: string
  wanted?: boolean
  byItself?: boolean
  ask: (text: string, options: { automatic: boolean; signal: AbortSignal }) => Promise<T>
  done?: (reply: T) => void
}

/**
 * One small question for AI about something that was typed. It is asked by itself once someone stops typing, if they
 * allowed that and `byItself` does, or on a tap. `done` hears the answer unless the words changed in the meantime.
 */
export function useSmallQuestion<T extends Reply>({ text, wanted = true, byItself = true, ask, done }: Options<T>) {
  const { cloud, settings } = useConnected()
  const [result, setResult] = useState<{ text: string; waiting?: boolean; automatic?: boolean; reply?: T }>({
    text: '',
  })
  const request = useRef<AbortController>(undefined)
  const asked = useRef('')
  async function look(automatic: boolean) {
    request.current?.abort()
    const control = new AbortController()
    request.current = control
    asked.current = text
    setResult({ text, waiting: true, automatic })
    const reply = await ask(text, { automatic, signal: control.signal })
    // A newer question has taken over.
    if (request.current !== control) return
    if (control.signal.aborted) {
      asked.current = ''
      return setResult({ text: '' })
    }
    // Nobody asked for this, so nobody has to hear that it did not work. The button is still there.
    const quiet = automatic && reply.problem
    setResult({ text, automatic, reply: quiet ? undefined : reply })
    done?.(reply)
  }
  const lookNow = useEffectEvent(() => {
    if (asked.current !== text) void look(true)
  })
  const able = cloud && wanted && text.length > 2
  const automatic = able && byItself && !!settings.automatic
  useEffect(() => {
    if (!automatic) return
    const timer = setTimeout(() => lookNow(), 700)
    return () => clearTimeout(timer)
  }, [automatic, text])
  useEffect(() => () => request.current?.abort(), [text, byItself])
  const now = result.text === text ? result : null
  return {
    look: able ? () => void look(false) : null,
    waiting: !!now?.waiting,
    automatic: !!now?.automatic,
    reply: now?.reply,
  }
}
