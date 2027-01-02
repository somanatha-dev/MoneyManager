import type { Me, Moving, Person } from '@/types'
import type { Account } from './account.js'

type Asked = Pick<Me, 'email' | 'moving'>
type Waiting = Pick<Person, 'name' | 'email' | 'moving'>

/** So many days nobody may have used the account before a new address counts without an answer. */
export const quietDays: number

// For the owner of the account
export const askTitle: (me: Asked & { moving: Moving }) => string
export const askShort: string
/** The words before and after the address. */
export const askText: (me: Asked & { moving: Moving }) => [who: string, what: string]
export const askNote: string
export const answered: (agree: boolean) => string

// For the super admin
export const moveHint: (person: Pick<Person, 'name' | 'invited'>) => string
export const waitingTitle: (person: Waiting & { moving: Moving }) => string
export const waitingText: (person: Waiting & { moving: Moving }) => string
export const forgotText: (person: Pick<Person, 'name' | 'email' | 'verified'>) => string
export const allowText: (person: Pick<Person, 'name'>) => string
export const lostText: (person: Pick<Person, 'name'>) => string

/** Something that was done with one's own account. */
export type OwnEvent = { id: string; action: string; at: string; detail?: string }
export type AddressActions = {
  /** Says yes or no to the address that waits. */
  answer: (agree: boolean) => Promise<void>
  history: () => Promise<OwnEvent[]>
}
export const movingOf: (account: Account) => AddressActions
