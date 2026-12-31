import type { CodeSent } from './account.js'

/** What happens, one thing after another. */
export const leavingNotes: { icon: string; text: string }[]
/** Shown to the super admin instead of the form. */
export const superNote: string
/** `erasedOn` is the day on which everything is erased for good. */
export const leftText: (erasedOn: string) => string
/** Where the code went, or why it did not. */
export const codeNote: (sent: Pick<CodeSent, 'to' | 'problem'>) => string
