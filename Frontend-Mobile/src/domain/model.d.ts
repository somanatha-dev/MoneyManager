import type { Filters, LedgerData, Loan, Row, EntryType, Summary, Period } from '@/types'

type Options = Intl.DateTimeFormatOptions
type Since = { since: string }
export const levels: string[]
export const names: Record<EntryType, string>
export const pad: (n: number) => string
export const uid: () => string
export const clock: (time?: number) => string
export const datePart: (date: string) => string
export function shift(day: string, by: number): string
export const advance: (month: string, n: number) => string
export const lastDay: (month: string) => string
export const days: (month: string) => number
export const dayOf: (month: string, n: number) => string
export const earlier: (x: string, y: string) => string
export const firstDay: (db: LedgerData, month: string) => number
export const evenPace: (db: LedgerData, month: string, day: number, limit: number) => number
export const weekStart: (day: string) => string
export const label: (date: string, options?: Options) => string
export function twelve(time: string): string
export const toInput: (amount?: number | null) => string
export function parseAmount(raw: string): number | null
/** Digits the way India groups them: 12,34,567. */
export function grouped(raw: string): string
export function money(paise: number): string
/** Where the cursor is after `shown` became `text`. */
export function caretIn(shown: string, text: string): number
/** What somebody has typed in a field with commas, and where the cursor belongs. */
export function typeAmount(
  before: string,
  text: string,
  caret: number,
  forward?: boolean
): { raw: string; caret: number }
export const sum: (rows: { amount: number }[]) => number
export const ofType: (rows: Row[], type: EntryType) => Row[]
export const expenses: (rows: Row[]) => Row[]
export const inbound: (row: Row) => boolean
/** The order of two dates. */
export const byDate: (a: string, b: string) => number
export const newest: (a: Row, b: Row) => number
export const during: (rows: Row[], from: string, to: string) => Row[]
export const effective: <T extends Since>(series: T[], month: string) => Partial<T>
export const upsert: <T extends Since>(series: T[], item: T) => T[]
export const ratio: (a: number, b: number) => number
export function summary(db: LedgerData, from: string, to: string): Summary
export function changeEntry(db: LedgerData, record: Row, remove?: boolean): LedgerData
export function outstanding(db: LedgerData, loan: Row, except?: string | null): number
export function periods(kind: string, anchor: string, custom: string[], today: string): Period
export function fresh(start: string): LedgerData
export const mask: string
export function formatAmount(amount: number, hidden: boolean, positive?: boolean): string
export function findMatches(rows: Row[], db: LedgerData, filters?: Partial<Filters>, hidden?: boolean): Row[]
export function unreviewedDates(db: LedgerData, from: string, to: string): string[]
export function dueReview(db: LedgerData, now: string, state: object, timestamp: number): string
export type { Loan }
