import type { LedgerData, Limits } from '@/types'

type Unit = 'day' | 'week' | 'month' | 'year' | 'custom'
type Span = { from: string; to: string }
type Period = Span & { unit: Unit; name: string; words: string; week?: number }
type Amount = { value: number; raw: string; index: number; marked: boolean }

export const tidy: (text: string) => string
export const capital: (text: string) => string
export function gist(text: string): string
export const numberPattern: string
export const toNumber: (word: string) => number
export function readAmounts(text: string): Amount[]
export function readDate(text: string, today: string, ahead?: boolean): { date: string; words: string } | null
export function nameMonth(month: string, today: string): string
export function nameSpan(from: string, to: string, today: string): string
export function readPeriod(text: string, today: string): Period | null
export function periodBefore(period: Span & { unit?: Unit }): Span
export const sameLength: (a: Span, b: Span) => boolean
export const daysIn: (span: Span) => number
export function readLimits(text: string): Limits
export function readLevel(text: string): number | null
export function readCategories(db: Pick<LedgerData, 'cats'>, text: string): { cats: string[]; name: string } | null
export function readSubject(text: string, period?: Period | null): string
export function readFilter(
  db: LedgerData,
  text: string,
  today: string
): (Limits & Span & { cats: string[]; name: string; period: string; level: number | null; text: string }) | null
