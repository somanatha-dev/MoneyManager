import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useApp } from '../../app/context.js'

/**
 * One small question for AI about something that was typed. It is asked by itself once someone stops typing, if they
 * allowed that and `byItself` does, or on a tap. `ask(text, { automatic, signal })` gives the answer, and `done` hears
 * about it unless the words changed in the meantime.
 */
export function useSmallQuestion({ text, wanted = true, byItself = true, ask, done }) {
  const { cloud, settings } = useApp().assist
  const [result, setResult] = useState({ text: '' })
  const request = useRef(null)
  const asked = useRef('')
  async function look(automatic) {
    request.current?.abort()
    const control = new AbortController()
    request.current = control
    asked.current = text
    setResult({ text, waiting: true, automatic })
    const answer = await ask(text, { automatic, signal: control.signal })
    // A newer question has taken over.
    if (request.current !== control) return
    if (control.signal.aborted) {
      asked.current = ''
      return setResult({ text: '' })
    }
    // Nobody asked for this, so nobody has to hear that it did not work. The button is still there.
    const quiet = automatic && answer.problem
    setResult({ text, automatic, ...(quiet ? {} : answer) })
    done?.(answer)
  }
  const lookNow = useEffectEvent(() => asked.current !== text && look(true))
  const able = cloud && wanted && text.length > 2
  const automatic = able && byItself && settings.automatic
  useEffect(() => {
    if (!automatic) return
    const timer = setTimeout(() => lookNow(), 700)
    return () => clearTimeout(timer)
  }, [automatic, text])
  useEffect(() => () => request.current?.abort(), [text, byItself])
  return { look: able ? () => look(false) : null, ...(result.text === text ? result : {}) }
}
