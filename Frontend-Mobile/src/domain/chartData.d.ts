import type { Row } from '@/types'

export type Group = { a: string; b: string; amount: number | null; rows: Row[]; future?: boolean; checked?: boolean }
export function everydaySeries(rows: Row[], count: number): number[]
export function spendingGroups(
  period: { from: string; to: string; length: number },
  kind: string,
  rows: Row[],
  reviewed: Record<string, boolean>
): Group[]
