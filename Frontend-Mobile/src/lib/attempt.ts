import type { LedgerData } from '@/types'

/** The rules for a ledger throw what is wrong with a change. Here that becomes a message for the form. */
export function attempt(make: () => LedgerData): { next?: LedgerData; text?: string } {
  try {
    return { next: make() }
  } catch (failure) {
    return { text: (failure as Error).message }
  }
}
