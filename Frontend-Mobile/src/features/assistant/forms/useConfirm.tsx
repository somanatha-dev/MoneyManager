import { useRef, useState } from 'react'
import { Button, Buttons } from '@/components/buttons'
import { Message } from '@/components/fields'
import { apply } from '@/domain/apply.js'
import type { Command } from '@/domain/commands.js'
import { useApp } from '@/state/app'
import { useConnected } from '../connected'
import type { ProposalState } from '../types'

/** What is saved, how that is announced, and the same change as an ordinary request. */
type Prepared = [body: object, message: string, command: Command]

/**
 * Saves a change that was read from a sentence, once, however often the button is pressed. One from the chat goes
 * to the server under its own id. One that was typed into a form is an ordinary change.
 */
export function useConfirm({ id }: { id?: string; state?: ProposalState } = {}) {
  const { db, today, save, close } = useApp()
  const { chats } = useConnected()
  const [problem, warn] = useState('')
  const done = useRef(false)
  /** `prepare` throws what is still missing. */
  function confirm(prepare: () => Prepared) {
    if (done.current) return
    warn('')
    try {
      const [body, message, command] = prepare()
      const request: Command = id ? [`/assistant/proposals/${id}/confirm`, body] : command
      const reopen = id ? () => chats.mark(id, 'open') : undefined
      if (!save(apply(db, command, today), message, request, reopen)) return
    } catch (error) {
      return warn((error as Error).message)
    }
    done.current = true
    if (id) chats.mark(id, 'done')
    close(99)
  }
  async function discard() {
    if (!id || (await chats.refuse(id))) close()
  }
  return { confirm, discard, problem, warn, prepared: !!id }
}

type ConfirmProps = { form: ReturnType<typeof useConfirm>; label: string; save: () => Prepared }

/** The buttons below a prepared change, for the footer of its sheet. */
export function Confirm({ form, label, save }: ConfirmProps) {
  const { error } = useApp()
  return (
    <>
      <Message>{form.problem || error}</Message>
      <Buttons>
        <Button grow onPress={form.discard}>
          {form.prepared ? 'Don’t save' : 'Cancel'}
        </Button>
        <Button grow tone="primary" onPress={() => form.confirm(save)}>
          {label}
        </Button>
      </Buttons>
    </>
  )
}
