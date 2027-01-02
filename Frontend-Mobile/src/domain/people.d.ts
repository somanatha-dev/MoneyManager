import type { Me, Person, Stopped } from '@/types'

type Who = Pick<Me, 'role'>

export const isSuper: (me: Who) => boolean
/** Runs MoneyManager and has no money in the account, so it opens the control centre. */
export const isControl: (me: Who, ledger: unknown) => boolean
/** Whether one looks after the other. */
export const leads: (me: Who, person: Who) => boolean
/** How many of the others can sign in, in words. */
export const accessText: (people: Person[]) => string
/** For how many days a deleted account can be restored. */
export const keptFor: number
export const tints: string[]
export const initials: (name: string) => string
export const firstName: (name: string) => string
export const validEmail: (email: string) => boolean
export const aliasOf: (email: string, word: string) => string
/** Ten digits, or nothing if it is not an Indian mobile number. */
export const mobile: (text: string) => string
/** "r•••@example.com" */
export const hiddenEmail: (email: string) => string
export const showMobile: (phone: string) => string
export function personProblem(
  details: Pick<Person, 'name' | 'email' | 'phone'>,
  others: Person[],
  password?: string | null
): string
export const givenText: (person: Person, password: string) => string
/** In short, how somebody is kept out. */
export const stoppedTitle: (stopped: Pick<Stopped, 'kind' | 'until'>) => string
export const personStatus: (person: Person) => string
/** Those who ask for a review and wait for an answer. */
export const asking: (people: Person[]) => Person[]
/** What the super admin should know before codes at sign-in are for everybody, or nothing. */
export const personHint: (person: Person) => string
export const historyWords: Record<string, string>
export const historyIcons: Record<string, string>
/** Things that the owner of an account did, and nobody else. */
export const byOwner: string[]
