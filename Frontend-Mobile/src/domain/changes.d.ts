import type { LedgerData } from '@/types'
import type { Changes } from './sync.js'

export function changesBetween(before: LedgerData, after: LedgerData): Changes
export function isSame(a: unknown, b: unknown): boolean
