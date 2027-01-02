import { useEffect, useRef } from 'react'
import { canRemind, clearReminders, nightsToAsk, planReminders } from '@/lib/reminders'

type Plan = {
  /** Whose ledger it is. Without one, what was planned stays as it is. */
  who: string
  /** Their name, when there are several accounts on this phone. */
  name: string
  on: boolean
  time: string
  today: string
  reviewed: Record<string, boolean>
}

/** Keeps the phone's own reminders in step with the ledger. Those of the other accounts are left alone. */
export function useNightlyReminder({ who, name, on, time, today, reviewed }: Plan) {
  const active = on && canRemind && !!who
  // A string, so the plan is only made again when a night really changes.
  const nights = active ? nightsToAsk(today, reviewed).join() : ''
  useEffect(() => {
    if (active) void planReminders(who, nights.split(',').filter(Boolean), time, name)
  }, [active, who, name, nights, time])
  // Only what was on a moment ago, and for the same account, has to be taken back.
  const before = useRef('')
  useEffect(() => {
    if (!active && who && before.current === who) void clearReminders(who)
    before.current = active ? who : ''
  }, [active, who])
}
