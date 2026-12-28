import { ApiError } from '@/lib/api'
import type { Me, Person, Role } from '@/types'
import { account, type AccountState } from './account'

/** Who is signed in, and the accounts an admin looks after. Each action throws what went wrong. */
export type Accounts = {
  /** False for the sample people, who only live on this phone. */
  real: boolean
  me: Me
  people: Person[]
  signedOut: boolean
  signIn: (email: string, password: string) => Promise<void>
  edit: (me: Me) => Promise<void>
  changePassword: (password: string, current: string) => Promise<void>
  /** Gives back the private link with which they choose a password. */
  create: (details: Pick<Person, 'name' | 'email' | 'role'>) => Promise<{ person: Person; link: string }>
  setAccess: (person: Person, on: boolean) => Promise<unknown>
  setRole: (person: Person, role: Role) => Promise<unknown>
  /** A new link for someone who has not chosen a password yet. */
  link: (person: Person) => Promise<string>
  /** Sends a link to their own inbox. Not even an admin sees it. */
  recover: (person: Person) => Promise<void>
}

const nobody: Me = { id: '', name: '', email: '', phone: '', role: 'Member' }

/** Some things need a password that was typed a moment ago. Asks for it and tries again. */
export async function withPassword<T>(task: () => Promise<T>, confirm: () => Promise<boolean>) {
  try {
    return await task()
  } catch (error) {
    if (!(error instanceof ApiError) || error.code !== 'REAUTH') throw error
    if (!(await confirm())) throw new ApiError('Nothing was changed. This needs your password.')
    return task()
  }
}

/** The accounts on the server. `confirm` asks for the password again, which looking after people needs. */
export function realAccounts({ me, people }: AccountState, confirm: () => Promise<boolean>): Accounts {
  function manage<T>(path: string, method: string, body: object = {}, revision?: number) {
    const headers: Record<string, string> = revision === undefined ? {} : { 'If-Match': `"${revision}"` }
    return withPassword(async () => (await account.call<T>(path, { method, body, headers })).data, confirm)
  }
  const find = ({ id }: Person) => account.get().people.find((person) => person.id === id)
  const replace = (person: Person) =>
    account.update({ people: account.get().people.map((item) => (item.id === person.id ? person : item)) })
  /** Each change to a person counts one up, so the next one has to know the last count. */
  async function tell<T extends { person: Person }>(person: Person, what: string, method: string, body = {}) {
    const answer = await manage<T>(`/admin/people/${person.id}/${what}`, method, body, find(person)?.revision)
    replace({ ...answer.person, on: find(person)?.on ?? answer.person.on })
    return answer
  }
  /** Shows the change at once, and takes it back if the server says no. */
  async function change(person: Person, what: string, body: Partial<Person>) {
    replace({ ...(find(person) ?? person), ...body })
    try {
      return (await tell(person, what, 'PUT', body)).person
    } catch (error) {
      replace(person)
      if (error instanceof ApiError && error.status === 412) account.loadPeople().catch(() => {})
      throw error
    }
  }
  return {
    real: true,
    me: me ?? nobody,
    people,
    signedOut: !me,
    signIn: account.signIn,
    async edit({ name, phone }) {
      const headers = { 'If-Match': `"${me!.revision}"` }
      const { data } = await account.call<Me>('/me', { method: 'PATCH', body: { name, phone }, headers })
      account.update({ me: data })
    },
    changePassword: account.changePassword,
    async create(details) {
      const made = await manage<{ person: Person; link: string }>('/admin/people', 'POST', details)
      account.update({ people: [...account.get().people, made.person] })
      return made
    },
    setAccess: (person, on) => change(person, 'access', { on }),
    setRole: (person, role) => change(person, 'role', { role }),
    link: async (person) => (await tell<{ person: Person; link: string }>(person, 'invitations', 'POST')).link,
    recover: async (person) => void (await tell(person, 'recovery', 'POST')),
  }
}
