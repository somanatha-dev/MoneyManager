import type { EntryType, LedgerData, Limits, Row } from '@/types'

/** Which entries are meant. */
export type EvidenceFilter = Limits & {
  from?: string
  to?: string
  types?: EntryType[]
  cats?: string[]
  level?: number | null
  fixed?: boolean | null
  ids?: string[]
  text?: string
}
/** Words, with every amount on its own so that it can be hidden. */
export type Parts = (string | { money: number; sign?: boolean })[]

export function evidence(db: LedgerData, filter: EvidenceFilter): Row[]
export const rupees: (amount: number, sign?: boolean) => { money: number; sign?: boolean }
export function say(strings: TemplateStringsArray, ...values: unknown[]): Parts
export const plain: (parts?: Parts | string | null, hidden?: boolean) => string
