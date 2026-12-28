import { useState } from 'react'
import { unpaid } from '@/domain/bills.js'
import { datePart, dayOf, earlier, effective, lastDay, summary } from '@/domain/model.js'
import type { LedgerData } from '@/types'
import { initialFilters, type AppState } from './app'

/** Which month and day of a ledger are on screen, and the figures that follow from them. */
export function useLedgerView(db: LedgerData, today: string) {
  const [cursor, setCursor] = useState<string | null>(null)
  const [reportFrom, setReportFrom] = useState<AppState['reportFrom']>(null)
  const [filters, setFilters] = useState(initialFilters)
  const date = cursor || today
  const month = datePart(date)
  const rate = effective(db.rates, month)
  const data = summary(db, month + '-01', earlier(today, lastDay(month)))
  const payDate = dayOf(month, rate.payday || 1)
  const selectDay = (day: string) => setCursor(day === today ? null : day)
  return {
    view: {
      db,
      today,
      date,
      month,
      rate,
      data,
      payDate,
      items: unpaid(db, today),
      salaryDue: Boolean(db.included !== month && rate.salary && !data.salary && payDate <= today),
      filters,
      setFilters,
      reportFrom,
      selectDay,
      goMonth: (value: string) => {
        if (value && value <= datePart(today)) selectDay(earlier(today, lastDay(value)))
      },
    },
    setReportFrom,
    /** Back to today, for when another ledger takes the place of this one. */
    startOver() {
      setCursor(null)
      setFilters(initialFilters)
    },
  }
}
