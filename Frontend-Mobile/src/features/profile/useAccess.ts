import { firstName } from '@/domain/people.js'
import { useApp } from '@/state/app'
import type { Person } from '@/types'

/** Turns sign-in on or off for one person. Undo puts it back. */
export function useAccess() {
  const { accounts, setToast } = useApp()
  async function change(person: Person, on: boolean, undo?: () => void) {
    try {
      await accounts.setAccess(person, on)
      setToast(undo ? { message: `${firstName(person.name)} ${on ? 'can' : 'can’t'} sign in now.`, undo } : null)
    } catch (error) {
      setToast({ message: (error as Error).message, problem: true })
    }
  }
  return (person: Person) => change(person, !person.on, () => void change(person, person.on))
}
