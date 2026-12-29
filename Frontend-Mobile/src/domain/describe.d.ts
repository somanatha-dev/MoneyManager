import type { Bill, BillItem, EntryType, LedgerData, Row } from '@/types'

/** An entry read from a sentence, as the fields of a form. Whatever was not said is empty. */
export type EntryDraft = {
  key: string
  type: EntryType
  note: string
  raw: string
  date: string
  cat: string
  level: string | number
  /** Why this category was filled in. */
  source?: string
  /** Whether it pays the bill it matches. Null until that is decided. */
  link: boolean | null
  loan?: string
  /** An expense that is already saved, to link to the bill instead of adding another. */
  existingId?: string | null
  /** The same thing really was paid twice. */
  createNew?: boolean
}
/** A bill read from a sentence. `unsaid` names what to ask for, and `replace` the bill it takes over from. */
export type BillDraft = Bill & { unsaid?: string[]; replace?: string }
export type SetupDraft = {
  salary: string
  payday: string
  limit: string
  reserve: string
  saving: string
  costs: { name: string; amount: number; bill: boolean }[]
  empty: boolean
  today: string
}
/** An entry to save, or the payment of a bill. */
export type NewEntry = Pick<Row, 'id' | 'type' | 'amount' | 'date' | 'time' | 'note' | 'cat' | 'level' | 'loan'> & {
  bill?: { id: string; original: string }
  existing?: string
  separate?: boolean
}
export type NewBill = Partial<Bill> & { id: string; name: string; replaces?: string }

export function matchBill(
  row: Pick<EntryDraft, 'type' | 'note' | 'date'>,
  db: LedgerData,
  today: string
): BillItem | undefined
export function sameAs(row: EntryDraft, records: Row[]): Row[]
export function linkable(row: EntryDraft, db: LedgerData, item?: BillItem): Row[]
export function readEntries(text: string, db: LedgerData, today: string): EntryDraft[]
export function entriesFrom(rows: EntryDraft[], db: LedgerData, today: string, time: string): NewEntry[]
export const isTooOften: (text: string) => boolean
export function readBills(text: string, db: LedgerData, today: string): BillDraft[]
export const likeBill: (bill: Bill, db: LedgerData) => Bill | null
export function billsFrom(rows: BillDraft[], db: LedgerData): NewBill[]
export function readSetup(text: string, today: string): SetupDraft
export function readGoal(text: string): {
  name: string
  target: number | null
  monthly: number | null
  /** In how many months the money is needed. */
  months: number | null
}
export const planMonth: (db: LedgerData, today: string) => string
