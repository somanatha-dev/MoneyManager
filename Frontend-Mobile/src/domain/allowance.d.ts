import type { Allowance, LedgerData } from '@/types'

export function nextPayday(db: LedgerData, today: string): string
export const dayIsOver: (db: LedgerData, today: string, time: string) => boolean
export function allowance(db: LedgerData, today: string, over?: boolean): Allowance | null
