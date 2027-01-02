import type { Account } from './account.js'
import type { SwitchedOff } from './rules.js'

/** Any stretch of days. */
export type Days = { from: string; to: string }
/** What somebody can still have this week. */
export type ExportState = { left: number; most: number; next: string; again: Days[]; off?: SwitchedOff }
export type ExportFile = { name: string; type: string; file: string }
export type Exports = {
  state: () => Promise<ExportState>
  make: (wish: Days & { format: 'excel' | 'pdf'; entries: boolean }) => Promise<ExportFile & ExportState>
}
export function exportPeriods(today: string): (Days & { id: string; name: string })[]
/** Why there are none for a while, or nothing. */
export const exportsOff: (state: ExportState | null) => string
export const exportDays: (days: Days) => string
export function exportsLeft(state: ExportState, days: Days): string
export const canExport: (state: ExportState, days: Days) => boolean
export const exportsOf: (account: Account, confirm: () => Promise<boolean>) => Exports
export const bytesOf: (base64: string) => Uint8Array<ArrayBuffer>
