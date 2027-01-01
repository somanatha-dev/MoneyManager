import { useEffect, useSyncExternalStore } from 'react'
import { useApp } from '../../app/context.js'

/** What broke and what the server can do: the last answer at once, and a fresh one as soon as it is here. */
export function useReports() {
  const { reports } = useApp().accounts
  useEffect(() => void reports.load(), [reports])
  return useSyncExternalStore(reports.subscribe, reports.get)
}
