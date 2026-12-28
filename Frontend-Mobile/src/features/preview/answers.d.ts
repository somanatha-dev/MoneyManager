import type { LedgerData } from '@/types'
import type { ChatContext, Goal, Reply, Topic } from './types'

export const examples: string[]
export const dates: (from: string, to: string) => string
export function compare(db: LedgerData, date?: string, review?: boolean, goals?: Goal[]): Reply
export function respond(
  db: LedgerData,
  input: string,
  topic?: Topic,
  context?: ChatContext | null,
  goals?: Goal[]
): Reply
