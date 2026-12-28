import type { BillItem, LedgerData, Row } from '@/types'
import type { Finding, Proposal } from './types'

export function repeatProposal(hits: Row[]): Proposal
export function findInsights(db: LedgerData, items: BillItem[], recurring: boolean): Finding[]
