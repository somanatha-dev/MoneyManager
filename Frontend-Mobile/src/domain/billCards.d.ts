import type { Bill, BillCard, BillItem, LedgerData, Row } from '@/types'

export function templateFor(name: string): number
export function billIcon(bill?: Bill | null): string
export function billCards(db: LedgerData, items: BillItem[]): BillCard[]
export const payments: (db: LedgerData, group: string) => Row[]
