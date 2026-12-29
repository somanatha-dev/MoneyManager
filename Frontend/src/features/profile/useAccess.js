import { useApp } from '../../app/context.js'
import { firstName } from '../../domain/people.js'

/** Turns sign-in on or off for one person. Undo puts it back. */
export function useAccess() {
  const { accounts, setToast } = useApp()
  async function change(person, on, undo) {
    try {
      await accounts.setAccess(person, on)
      const message = firstName(person.name) + (on ? ' can sign in now.' : ' can no longer sign in.')
      setToast(undo ? { message, undo } : null)
    } catch (error) {
      setToast({ message: error.message, problem: true })
    }
  }
  return (person) => change(person, !person.on, () => change(person, person.on))
}
