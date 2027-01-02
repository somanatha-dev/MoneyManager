import type { Report, ReportsState } from './reports.js'

export const controlName: string
/** Stands where others have their entries. */
export const controlNote: string
/** The parts of the super admin page, with their icons. */
export const controlPages: ['Overview' | 'People' | 'Controls' | 'Health' | 'You', string][]

/** What the server can do right now. */
export type Server = {
  version: string
  started: string
  email: 'ok' | 'off' | 'failing' | 'checking'
  codes: string
  codesFor: string
  ai: { ready: boolean; reason: string; hint?: string }
  app: string
}
export type Tone = 'good' | 'warn' | ''
export function healthRows(server: Server): { icon: string; name: string; text: string; tone: Tone }[]
/** The one thing to know, or nothing while it is looked up. */
export function healthTitle(
  state: Omit<ReportsState, 'problem' | 'list'> & { list: Pick<Report, 'state'>[] | null }
): string

/** For a super admin from before version 3, whose money is in the same account. */
export const apartTitle: string
export const apartText: string
export const apartAction: string
export const apartNote: (email: string) => string
export const apartProblem: (details: { name: string; email: string; password: string }, me: { email: string }) => string
