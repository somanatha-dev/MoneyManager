import type { Person, PersonEvent, Role } from '@/types'
import type { Account } from './account.js'

export type NewPerson = Pick<Person, 'name' | 'email' | 'phone' | 'role'> & { password?: string }
/** What an admin does with other people's accounts. Each action throws what went wrong. */
export type PeopleActions = {
  /** The password for their first sign-in is shown once and never again. */
  create: (details: NewPerson) => Promise<{ person: Person; password: string }>
  update: (person: Person, details: Partial<Pick<Person, 'name' | 'email' | 'phone'>>) => Promise<unknown>
  setAccess: (person: Person, on: boolean) => Promise<unknown>
  setRole: (person: Person, role: Role) => Promise<unknown>
  givePassword: (person: Person, password: string | null) => Promise<string>
  signOutEverywhere: (person: Person) => Promise<unknown>
  remove: (person: Person) => Promise<unknown>
  bringBack: (person: Person) => Promise<unknown>
  erase: (person: Person) => Promise<void>
  /** What admins did: to one person, or to everyone. */
  history: (person?: Person) => Promise<PersonEvent[]>
}
export function peopleOf(account: Account, confirm: () => Promise<boolean>): PeopleActions
