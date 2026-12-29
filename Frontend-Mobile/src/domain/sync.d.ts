import type { Bill, Category, Goal, Hint, LedgerData, Row } from '@/types'

type Kind = 'rows' | 'cats' | 'bills' | 'goals' | 'hints'
export type Changes = {
  rows: Row[]
  cats: Category[]
  bills: Bill[]
  goals?: Goal[]
  hints?: Hint[]
  removed: Partial<Record<Kind, string[]>>
  /** The checked days of each month in which one changed. */
  reviewed: Record<string, string[]>
  settings?: Omit<LedgerData, Kind | 'reviewed'>
}
/** A whole ledger, only what changed, or neither when nothing did. */
export type News = { ledger?: LedgerData | null; changes?: Changes }

export function follow(db: LedgerData, news: News): LedgerData
export function follow(db: LedgerData | null, news: News): LedgerData | null
