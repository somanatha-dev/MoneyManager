import type { LedgerData } from '@/types'
import type { Command } from './commands.js'

export function apply(db: LedgerData, command: Command, today: string): LedgerData
