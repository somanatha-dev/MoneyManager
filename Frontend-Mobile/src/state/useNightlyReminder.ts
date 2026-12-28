import { useEffect } from 'react'
import { canRemind, clearReminders, nightsToAsk, planReminders } from '@/lib/reminders'

type Plan = { on: boolean; time: string; today: string; reviewed: Record<string, boolean> }

/** Keeps the phone's own reminders in step with the ledger. */
export function useNightlyReminder({ on, time, today, reviewed }: Plan) {
  const active = on && canRemind
  // A string, so the plan is only made again when a night really changes.
  const nights = active ? nightsToAsk(today, reviewed).join() : ''
  useEffect(() => {
    if (!active) return
    planReminders(nights.split(',').filter(Boolean), time)
    return () => void clearReminders()
  }, [active, nights, time])
}
