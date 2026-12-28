import type { Category, LedgerData, Loan, Row, Summary } from '@/types'

export type CategoryTotal = Category & { amount: number }
export const spentByCategory: (db: LedgerData, rows: Row[]) => CategoryTotal[]
export function topLeak(db: LedgerData, rows: Row[]): { cat: CategoryTotal; amount: number; total: number } | undefined
export function dailyTotals(rows: Row[], month: string, to: string): number[]
export const planPerDay: (data: Summary, month: string) => number
export function weekSoFar(
  db: LedgerData,
  date: string,
  today: string
): { from: string; to: string; rows: Row[]; before: number }
export const openLoans: (db: LedgerData) => Loan[]
export type Notice = { title: string; text: string; open: [kind: any, options?: any]; quiet?: boolean }
export function notices(app: {
  db: LedgerData
  data: Summary
  month: string
  today: string
  salaryDue: boolean
  fmt: (paise: number) => string
}): Notice[]
