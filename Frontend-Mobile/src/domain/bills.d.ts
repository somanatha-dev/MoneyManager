import type { Bill, BillChange, BillItem, LedgerData, Row } from '@/types'

export const templates: string[]
export const billIcons: string[]
export function rule(template?: number): Bill
export const demoBills: () => Bill[]
export const cadence: (interval: number | null) => string
export function relative(day: string, today: string): string
export function validDate(day: unknown): boolean
export function slot(bill: Bill, i: number): string | null
export function unpaid(db: LedgerData, today: string): BillItem[]
export function amend(db: LedgerData, item: BillItem, patch: BillChange): LedgerData
export function retire(db: LedgerData, bill: Bill, today: string, status?: Bill['status'], cutoff?: string): LedgerData
export function successor(db: LedgerData, bill: Bill, today: string, patch: Partial<Bill>, cutoff?: string): LedgerData
export function likelyMatches(db: LedgerData, item: BillItem, amount: number | null, date: string): Row[]
export function recordBill(
  db: LedgerData,
  item: BillItem,
  fields: Partial<Row>,
  today: string,
  existingId?: string
): LedgerData
export const fullDate: (day: string) => string
