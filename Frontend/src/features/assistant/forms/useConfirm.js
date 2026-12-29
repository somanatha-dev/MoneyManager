import { useRef, useState } from 'react'
import { useApp } from '../../../app/context.js'
import { apply } from '../../../domain/apply.js'

/**
 * Saves a change that was read from a sentence, once, however often the button is pressed. One from the chat goes
 * to the server under its own id. One that was typed into a form is an ordinary change.
 */
export function useConfirm({ id }) {
  const { db, today, save, close, assist } = useApp()
  const [problem, warn] = useState('')
  const done = useRef(false)
  /** `prepare` gives `[body, message, command]`, or throws what is still missing. */
  function confirm(prepare) {
    if (done.current) return
    warn('')
    try {
      const [body, message, command] = prepare()
      const request = id ? [`/assistant/proposals/${id}/confirm`, body] : command
      const reopen = id && (() => assist.chats.mark(id, 'open'))
      if (!save(apply(db, command, today), message, request, reopen)) return
    } catch (error) {
      return warn(error.message)
    }
    done.current = true
    if (id) assist.chats.mark(id, 'done')
    close(99)
  }
  async function discard() {
    if (!id || (await assist.chats.refuse(id))) close()
  }
  return { confirm, discard, problem, warn, prepared: !!id }
}
