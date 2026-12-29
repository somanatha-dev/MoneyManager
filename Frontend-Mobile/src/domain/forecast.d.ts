import type { Bill, BillItem, Goal, LedgerData, Loan } from '@/types'

export type Forecast = {
  payday: string
  end: string
  cash: number
  cost: number
  bills: BillItem[]
  fixed: number
  estimates: number
  loans: Loan[]
  owed: number
  kept: number
  planned: number
  gap: { date: string; short: number; name: string } | null
  pending: BillItem[]
  left: number
  days: number
  usual: number | null
}
export function forecast(
  db: LedgerData,
  today: string,
  options?: { cost?: number; until?: string; saving?: number }
): Forecast | null
export const isReached: (goal: Goal) => boolean
export function goalPlan(
  goal: { target: number | null; monthly: number | null; saved?: number; last?: string },
  today: string
): { rest: number; count: number; final: number; finish: string } | null
type MonthBills = { due: { b: Bill; date: string; amount: number | null }[]; total: number; pending: unknown[] }
export function monthlyBills(db: LedgerData): {
  regular: { b: Bill; monthly: number }[]
  total: number
  unknown: Bill[]
}
export function budgetPlan(
  db: LedgerData,
  today: string
): {
  month: string
  current: { budget: number | null; fixed: number }
  budget: number | null
  fixed: number
  salary: number | null
  bills: MonthBills
  saving: number
  usual: number | null
  length: number
}
