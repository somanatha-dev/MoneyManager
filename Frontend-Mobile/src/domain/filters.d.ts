import type { Filters, LedgerData, Row } from '@/types'
import type { EvidenceFilter } from './evidence.js'

export type FilterChip = { label: string; drop: string[] }

export const initialFilters: Filters
export function asFilters(filter: EvidenceFilter): Filters | null
export function asScope(filters: Filters, rows: Row[], span: { from: string; to: string }): EvidenceFilter
export function filterChips(filters: Filters, db: LedgerData, today: string): FilterChip[]
export function searchFor(db: LedgerData, text: string, today: string): { filters: Filters; chips: FilterChip[] } | null
export function placeOf(filters: Filters, today: string): { month: string | null; filters: Filters }
export function clearFilters(filters: Filters, drop: string[]): Filters
