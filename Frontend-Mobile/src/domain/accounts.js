// What the super admin does with other people's accounts, the same in both apps. The server decides whether it is allowed.
import { withPassword } from './account.js'

/** For each signed-in account, the change that is on its way. */
const turns = new WeakMap()

/**
 * Each action throws what went wrong. `account` is from createAccount, and `confirm` asks for the password again when it
 * was typed too long ago.
 */
export function peopleOf(account, confirm) {
  const list = () => account.get().people
  const find = ({ id }) => list().find((person) => person.id === id)
  const put = (person) => account.update({ people: list().map((item) => (item.id === person.id ? person : item)) })

  async function ask(method, path, body, revision) {
    const headers = revision === undefined ? {} : { 'If-Match': `"${revision}"` }
    const answer = await withPassword(() => account.call('/admin/people' + path, { method, body, headers }), confirm)
    return answer.data
  }
  /** One after another, because each change has to name the count that the one before it left. */
  function change(person, method, path = '', body = undefined) {
    const now = (turns.get(account) ?? Promise.resolve()).then(async () => {
      try {
        const data = await ask(method, `/${person.id}${path}`, body, (find(person) ?? person).revision)
        put(data.person)
        return data
      } catch (error) {
        // Someone else changed this person, or they are gone. The list says how it is now.
        if ([404, 409, 412].includes(error.status)) await account.loadPeople().catch(() => {})
        throw error
      }
    })
    turns.set(account, now.catch(() => {}))
    return now
  }

  return {
    /** Gives back the person and the password for their first sign-in. It is shown once and never again. */
    async create(details) {
      const made = await ask('POST', '', details)
      account.update({ people: [...list(), made.person] })
      return made
    },
    update: (person, details) => change(person, 'PATCH', '', details),
    /** Suspends or locks an account, as in domain/stopped.js. */
    stop: (person, body) => change(person, 'PUT', '/stopped', body),
    /** Opens it again. */
    lift: (person) => change(person, 'PUT', '/stopped', { kind: null }),
    /** It waits for the owner, as in domain/moving.js. */
    setAddress: (person, email) => change(person, 'PUT', '/address', { email }),
    keepAddress: (person) => change(person, 'DELETE', '/address'),
    /**
     * Only while nobody has used the account. Without a password of your own the server makes one up. Either way they
     * choose another when they sign in.
     */
    givePassword: async (person, password) =>
      (await change(person, 'PUT', '/password', password ? { password } : {})).password,
    signOutEverywhere: (person) => change(person, 'DELETE', '/sessions'),
    remove: (person) => change(person, 'DELETE'),
    bringBack: (person) => change(person, 'POST', '/restore'),
    async erase(person) {
      await change(person, 'POST', '/erase')
      account.update({ people: list().filter(({ id }) => id !== person.id) })
    },
    /** What was done with the accounts: with one, or with all. */
    history: async (person) =>
      (await account.call(person ? `/admin/people/${person.id}/history` : '/admin/history')).data.events,
  }
}
