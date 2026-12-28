import type { BillItem, LedgerData, Row } from '@/types'
import type { DraftBill, DraftEntry, PreviewLedger, SetupKey } from './types'

export const today: string
export const month: string
export const start: string
export const next: string
export const scenarios: string[]
export function fixture(scenario?: string): PreviewLedger
export type Projection = {
  payday: string
  bills: BillItem[]
  fixed: number
  estimates: number
  loan: number
  pending: number
  left: number
}
export function projection(db: LedgerData, cash: number, cost: number, saving: number): Projection | null
export const keyword: (text: string) => string
export function suggestion(
  note: string,
  db: LedgerData,
  rules: Record<string, string>
): { cat?: string; source: string } | null
export function readEntries(text: string, db: LedgerData, rules: Record<string, string>): DraftEntry[]
export function matchBill(row: DraftEntry, db: LedgerData): BillItem | undefined
export function matches(row: DraftEntry, records: Row[]): Row[]
export function candidates(row: DraftEntry, db: LedgerData, item?: BillItem): Row[]
export function batch(db: LedgerData, rows: DraftEntry[], allow?: boolean): LedgerData
export function billDrafts(text: string): DraftBill[]
export function setupValues(text: string): Record<SetupKey, string>
