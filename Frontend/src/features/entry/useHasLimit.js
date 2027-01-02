import { useMemo } from 'react'
import { useApp } from '../../app/context.js'
import { allowance, dayIsOver } from '../../domain/allowance.js'

/** Whether there is a limit, and so something to say about what is left of it. */
export function useHasLimit() {
  const { db, today, time } = useApp()
  return useMemo(() => !!allowance(db, today, dayIsOver(db, today, time)), [db, today, time])
}
