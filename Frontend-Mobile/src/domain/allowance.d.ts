import type { Allowance, LedgerData } from '@/types'

export function nextPayday(db: LedgerData, today: string): string
export function salaryIsDue(db: LedgerData, month: string, today: string): boolean
export const dayIsOver: (db: LedgerData, today: string, time: string) => boolean
export function allowance(db: LedgerData, today: string, over?: boolean): Allowance | null
export function untilText(share: Allowance): string
