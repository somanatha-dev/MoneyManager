import { useApp } from '../../app/context.js'
import { firstName } from '../../domain/people.js'

// Turns sign-in on or off for one person. Undo puts it back.
export function useAccess() {
  const { accounts, setToast } = useApp()
  return (person) => {
    const before = accounts.people
    accounts.update({ people: before.map((item) => (item.id === person.id ? { ...item, on: !item.on } : item)) })
    setToast({
      message: `${firstName(person.name)} ${person.on ? 'can’t' : 'can'} sign in now.`,
      undo: () => {
        accounts.update({ people: before })
        setToast(null)
      },
    })
  }
}
