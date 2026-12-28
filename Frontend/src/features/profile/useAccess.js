import { useApp } from '../../app/context.js'
import { firstName } from '../../domain/people.js'

// Turns sign-in on or off for one person. Undo puts it back.
export function useAccess() {
  const { accounts, setToast } = useApp()
  return (person) => {
    if (accounts.online) {
      return accounts.manage(person, 'access', { on: !person.on }).then(result => {
        if (result) setToast({
          message: firstName(person.name) + (result.person.on ? ' can sign in now.' : ' can no longer sign in.'),
          undo: async () => {
            if (await accounts.manage(result.person, 'access', { on: person.on })) setToast(null)
          },
        })
      })
    }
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
