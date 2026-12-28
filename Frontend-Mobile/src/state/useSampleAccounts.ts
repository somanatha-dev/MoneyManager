import { useEffect, useState } from 'react'
import { uid } from '@/domain/model.js'
import { createPerson, inviteLink, sampleMe, samplePeople } from '@/domain/people.js'
import type { Me, Person } from '@/types'
import type { Accounts } from './accounts'
import { read, store } from './store'

type Saved = { me: Me; people: Person[] }
const isAccounts = (value: any) => typeof value?.me?.name === 'string' && Array.isArray(value.people)
const samples = (): Saved => ({ me: { id: 'sample', ...sampleMe }, people: samplePeople() })

/** The people in the sample data. `keep` stores what is changed on this phone. */
export function useSampleAccounts(keep: boolean): Accounts {
  const [state, setState] = useState<Saved>(
    () => (keep && read<Saved | null>('accounts', null, isAccounts).value) || samples()
  )
  const [initial] = useState(state)
  // When the phone cannot store it, a change still applies until the app is closed.
  useEffect(() => {
    if (keep && state !== initial) store('accounts', state)
  }, [keep, state, initial])
  const update = (change: (old: Saved) => Partial<Saved>) => setState((old) => ({ ...old, ...change(old) }))
  const change = async (person: Person, patch: Partial<Person>) =>
    update(({ people }) => ({ people: people.map((item) => (item.id === person.id ? { ...item, ...patch } : item)) }))
  return {
    ...state,
    real: false,
    signedOut: false,
    signIn: async () => {},
    edit: async (me) => update(() => ({ me })),
    changePassword: async () => {},
    async create(details) {
      const person = createPerson(state.people, uid(), details)
      update(({ people }) => ({ people: [...people, person] }))
      return { person, link: inviteLink(person) }
    },
    setAccess: (person, on) => change(person, { on }),
    setRole: (person, role) => change(person, { role }),
    link: async (person) => inviteLink(person),
    recover: async () => {},
  }
}
