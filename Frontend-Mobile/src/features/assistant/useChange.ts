import type { Command } from '@/domain/commands.js'
import { apply } from '@/domain/apply.js'
import { useApp } from '@/state/app'

/** Saves a change that needs no more questions. It shows at once, and is sent when it can be. */
export function useChange() {
  const { db, today, save } = useApp()
  return (command: Command, message: string) => save(apply(db, command, today), message, command)
}
