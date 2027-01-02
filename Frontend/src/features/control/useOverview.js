import { useEffect, useSyncExternalStore } from 'react'
import { useApp } from '../../app/context.js'

/** The totals of the service: the last answer at once, and a fresh one as soon as it is here. */
export function useOverview() {
  const { overview } = useApp().accounts
  useEffect(() => void overview.load(), [overview])
  return useSyncExternalStore(overview.subscribe, overview.get)
}
