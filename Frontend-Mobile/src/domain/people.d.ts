import type { Me, Person, Role } from '@/types'

type Who = Pick<Me, 'role'>
type Action =
  | ('access' | 'details' | 'password' | 'devices' | 'role' | 'email' | 'address' | 'keepAddress')
  | ('remove' | 'restore' | 'erase' | 'history')

export const isSuper: (me: Who) => boolean
export const isAdmin: (me: Who) => boolean
export const leads: (me: Who, person: Who) => boolean
/** Only decides what is offered. The server checks it again. */
export const can: (me: Who, person: Who, action: Action) => boolean
/** The roles that this person may give to someone. */
export const rolesFor: (me: Who) => Role[]
export const roleNotes: Record<'Member' | 'Admin', string> & Partial<Record<Role, string>>
/** How many of the others can sign in, in words. */
export const accessText: (people: Person[]) => string
/** For how many days a deleted account can be restored. */
export const keptFor: number
export const tints: string[]
export const initials: (name: string) => string
export const firstName: (name: string) => string
export const validEmail: (email: string) => boolean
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
export const personStatus: (person: Person) => string
/** What an admin should know before codes at sign-in are for everybody, or nothing. */
export const personHint: (person: Person) => string
export const historyWords: Record<string, string>
export const historyIcons: Record<string, string>
/** Things that the owner of an account did, and nobody else. */
export const byOwner: string[]
