import { useIsFocused } from 'expo-router'
import { useEffect, useSyncExternalStore } from 'react'
import { useApp } from '@/state/app'

/** The totals of the service: the last answer at once, and a fresh one each time its page is opened. */
export function useOverview() {
  const { overview } = useApp().accounts
  // A tab stays there while another one is open.
  const isOpen = useIsFocused()
  useEffect(() => {
    if (isOpen) void overview.load()
  }, [overview, isOpen])
  return useSyncExternalStore(overview.subscribe, overview.get)
}
