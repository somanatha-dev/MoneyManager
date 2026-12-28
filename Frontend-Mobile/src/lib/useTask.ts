import { useState } from 'react'
import { feel } from './haptics'

/** Runs something that takes a moment. `message` says what went wrong, `busy` keeps it from starting twice. */
export function useTask() {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  async function run(task: () => Promise<unknown>) {
    if (busy) return
    setMessage('')
    setBusy(true)
    try {
      await task()
    } catch (error) {
      feel.problem()
      setMessage((error as Error).message)
    }
    setBusy(false)
  }
  return { busy, message, setMessage, run }
}
