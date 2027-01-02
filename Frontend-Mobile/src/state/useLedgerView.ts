import { useState } from 'react'
import { salaryIsDue } from '@/domain/allowance.js'
import { unpaid } from '@/domain/bills.js'
import { placeOf } from '@/domain/filters.js'
import { datePart, dayOf, earlier, effective, lastDay, summary } from '@/domain/model.js'
import type { Filters, LedgerData } from '@/types'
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
  const goMonth = (value: string) => {
    if (value && value <= datePart(today)) selectDay(earlier(today, lastDay(value)))
  }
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
      salaryDue: salaryIsDue(db, month, today),
      filters,
      setFilters,
      reportFrom,
      selectDay,
      goMonth,
    },
    /** Filters that come from somewhere else also say which month they are about. */
    applyFilters(wanted: Filters) {
      const place = placeOf(wanted, today)
      setFilters(place.filters)
      if (place.month) goMonth(place.month)
    },
    setReportFrom,
    /** Back to today, for when another ledger takes the place of this one. */
    startOver() {
      setCursor(null)
      setFilters(initialFilters)
      setReportFrom(null)
    },
  }
}
