import type { Hint, LedgerData } from '@/types'

export type Suggested = { cat?: string; source: string; hint?: Hint }

export const words: (text: string) => string
export function remembered(db: LedgerData, note: string): Hint | null
export function toRemember(db: LedgerData, note: string, cat: string): string
export function suggestCategory(note: string, db: LedgerData): Suggested | null
