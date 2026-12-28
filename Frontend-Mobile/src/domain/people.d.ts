import type { Me, Person, Role } from '@/types'

export const roles: Role[]
export const roleNotes: Record<Role, string>
export const tints: string[]
export const sampleMe: Omit<Me, 'id'>
export const samplePeople: () => Person[]
export const initials: (name: string) => string
export const firstName: (name: string) => string
export const validEmail: (email: string) => boolean
export const personStatus: (person: Person) => string
export const createPerson: (people: Person[], id: string, details: Pick<Person, 'name' | 'email' | 'role'>) => Person
export const inviteLink: (person: Person) => string
