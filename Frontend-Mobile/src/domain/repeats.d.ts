import type { Bill, LedgerData, Row } from '@/types'

/** A payment that keeps coming back, and when it is due next. */
export type Repeat = {
  key: string
  name: string
  rows: Row[]
  interval: number
  amount: number
  variable: boolean
  next: string
  anchor: number
}
export function findRepeats(db: LedgerData, today: string, dismissed?: string[]): Repeat[]
export function billFrom(repeat: Repeat): Bill
