import type { Category, LedgerData, RankedCategory } from '@/types'

/** Every icon a category can have, with what it stands for. */
export const pictures: Record<string, string>
export const guessIcon: (name: string) => string
export function categoryLook(cat?: Category | null): { icon: string; tint: string }
export function iconChoices(name: string, current?: string | null, count?: number): string[]
export function rankCategories(db: LedgerData): RankedCategory[]
/** Two rows of five on the form for an entry. */
export const fewCategories: number
/** Those used last, the newest first, and then those without an entry. */
export function recentCategories(db: LedgerData, count?: number): Category[]
/** Ids of categories, of which none moves while a form is open. */
export function keepPlaces(before: string[], now: string[]): string[]
export function matchCategories(db: LedgerData, text: string): RankedCategory[]
export const exactCategory: (db: LedgerData, text: string) => Category | undefined
export function newCategory(
  db: LedgerData,
  id: string,
  name: string,
  icon?: string
): Category & { icon: string; tint: string }
export const nameFrom: (text: string) => string
export const fitsAsName: (name: string) => boolean
export function parseQuick(text: string): { amount: string; words: string }
export const withCategory: (db: LedgerData, category?: Category | null) => LedgerData
