import type { Account, Disk } from './account.js'

export type ReportKind = 'crash' | 'error'
/** What a phone says about itself. A browser needs only the screen. */
type About = { screen?: string; app?: string; system?: string; device?: string }
export type Reporter = {
  /** Never throws, and never waits. */
  tell: (kind: ReportKind, error: unknown) => void
  /** What somebody wrote about the crash they see. False when it has to wait for the next start. */
  explain: (text: string) => Promise<boolean>
  send: () => Promise<void>
  /** Whether whoever is signed in lets reports be sent. */
  isAllowed: () => boolean
}
export const contacts: [RegExp, string][]
export function cleanNote(text: unknown): string
export function cleanWhat(text: string): string
export const cleanPlace: (lines: string[]) => string[]
export function placeOf(error: unknown): string[]
export const cleanScreen: (text: string) => string
export function createReporter(options: { account: Account; kept: Disk; about: () => About }): Reporter
