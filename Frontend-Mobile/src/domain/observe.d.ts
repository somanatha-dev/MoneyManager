import type { BillItem, LedgerData, Row } from '@/types'
import type { EvidenceFilter, Parts } from './evidence.js'
import type { Repeat } from './repeats.js'

/** Something worth pointing out, with the entries it is about. */
export type Observed = {
  key: string
  weight: number
  title: string
  text: Parts
  filter?: EvidenceFilter
  before?: EvidenceFilter
  question?: string
  repeat?: Repeat
}
export function observe(
  db: LedgerData,
  today: string,
  options?: { dismissed?: string[]; repeats?: boolean }
): Observed[]
export const ordinal: (n: number) => string
export function oneOff(rows: Row[], before: Row[], gap: number): Row | null
export function dayHints(
  db: LedgerData,
  date: string,
  today: string
): { twins: [Row, Row][]; usual: Row[]; bills: BillItem[] }
