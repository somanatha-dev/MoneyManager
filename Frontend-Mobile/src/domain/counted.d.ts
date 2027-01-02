import type { Preferences } from '@/types'

export type PartId = 'entries' | 'bills' | 'check' | 'plan' | 'goals' | 'ask' | 'files' | 'backup'
/** What may be counted, as soon as somebody says yes. */
export const parts: { id: PartId; name: string; icon: string; text: string }[]
/** A smaller number of people is never shown. */
export const fewest: number
export const isAsked: (prefs: Pick<Preferences, 'counted'>) => boolean
export const partsText: string

export const countTitle: string
export const countText: string
export const countYes: string
export const countNo: string
export const countAnswered: (yes: boolean) => string
export const countName: string
export const countPromise: string
