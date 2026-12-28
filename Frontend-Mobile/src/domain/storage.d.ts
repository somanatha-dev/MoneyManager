import type { LedgerData, Preferences } from '@/types'

export const migrateLedger: (value: any) => LedgerData
export const migratePrefs: (value: any) => Preferences
/** `error` is set when something is saved but cannot be read. It is then left as it is. */
export function readLocal<T>(name: string, fallback: T, isValid?: (value: any) => unknown): { value: T; error: string }
export function writeLocal(name: string, value: unknown): void
export function isLedger(value: any): value is LedgerData
export function isPreferences(value: any): value is Partial<Preferences>
