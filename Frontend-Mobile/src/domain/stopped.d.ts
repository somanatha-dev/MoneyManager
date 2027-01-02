import type { Person, Stopped } from '@/types'

export type StopKind = Stopped['kind']
/** What the super admin does. Without a kind the account is open again. */
export type Stop = { kind: 'suspended'; until?: string; words: string } | { kind: 'locked' } | { kind: null }
/** What a suspended person gets for the right password. The ticket opens what they can still do, for half an hour. */
export type Paused = {
  ticket: string
  name: string
  until?: string
  words?: string
  /** What they have written already. */
  review?: string
  /** Whether there are any records to save. */
  entries: boolean
}
type Names = Pick<Person, 'name'>

export const kinds: StopKind[]
export const stopChoices: (today: string) => { name: string; until?: string }[]
export const longestWords: number
export const longestReview: number
export const stopNotes: (name: string) => Record<StopKind, string>
export const lockHint: (person: Person) => string
export const stoppedText: (stopped: Stopped, name: string) => string
export const reviewLine: (person: Names & { stopped: Stopped & { review: NonNullable<Stopped['review']> } }) => string
export const liftWords: Record<StopKind, string>
export function stoppedToast(name: string, stop: { kind?: StopKind | null; until?: string }): string

export const pausedTitle: string
export const pausedUntil: (paused: Pick<Paused, 'until'>) => string
export const pausedWhy: (paused: Pick<Paused, 'words'>) => string
export const pausedCalm: string
export const backupName: string
export const backupText: string
export const reviewName: string
export const reviewText: string
export const reviewHint: string
export const reviewSent: string
export const reviewAsked: (text: string) => string
export const leaveName: string
export const leaveText: string

type Request = <T>(path: string, options: { method: string; body: object }) => Promise<{ data: T }>
export function pausedActions(
  request: Request,
  ticket: string
): {
  backup: () => Promise<{ data: { saved: string; ledger: import('@/types').LedgerData } }>
  review: (text: string) => Promise<void>
  /** Gives back the day on which everything is erased for good. */
  leave: (password: string) => Promise<string>
}
