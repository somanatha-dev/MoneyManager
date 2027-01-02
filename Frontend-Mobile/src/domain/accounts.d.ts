import type { Person, PersonEvent } from '@/types'
import type { Account } from './account.js'
import type { Stop } from './stopped.js'

export type NewPerson = Pick<Person, 'name' | 'email' | 'phone'> & { password?: string }
/** What the super admin does with other people's accounts. Each action throws what went wrong. */
export type PeopleActions = {
  /** The password for their first sign-in is shown once and never again. */
  create: (details: NewPerson) => Promise<{ person: Person; password: string }>
  update: (person: Person, details: Partial<Pick<Person, 'name' | 'email' | 'phone'>>) => Promise<{ person: Person }>
  /** Suspends or locks an account. */
  stop: (person: Person, stop: Stop) => Promise<unknown>
  /** Opens it again. */
  lift: (person: Person) => Promise<unknown>
  /** It waits for the owner of the account. */
  setAddress: (person: Person, email: string) => Promise<{ person: Person }>
  keepAddress: (person: Person) => Promise<unknown>
  /** Only while nobody has used the account. */
  givePassword: (person: Person, password: string | null) => Promise<string>
  signOutEverywhere: (person: Person) => Promise<unknown>
  remove: (person: Person) => Promise<unknown>
  bringBack: (person: Person) => Promise<unknown>
  erase: (person: Person) => Promise<void>
  /** What was done with the accounts: with one, or with all. */
  history: (person?: Person) => Promise<PersonEvent[]>
}
export function peopleOf(account: Account, confirm: () => Promise<boolean>): PeopleActions
