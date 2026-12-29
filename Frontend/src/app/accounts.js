// Your own details, and the people an admin looks after.
import { withPassword } from '../domain/account.js'
import { peopleOf } from '../domain/accounts.js'
import { account, signOut } from './session.js'

/** `confirm` asks for the password again, and `warn` shows a problem. Everything else throws what went wrong. */
export function accountsOf({ me, people }, { confirm, warn }) {
  return {
    ...peopleOf(account, confirm),
    me,
    people,
    signOut: () => signOut().catch(warn),
    async edit({ name, phone, email }) {
      const headers = { 'If-Match': '"' + me.revision + '"' }
      const body = { name, phone }
      const { data } = await withPassword(() => account.call('/me', { method: 'PATCH', body, headers }), confirm)
      account.update({ me: data })
      if (email.trim().toLowerCase() === me.email) return true
      location.assign('/account/email')
      return false
    },
    /** Proves that it is still the same person. */
    confirm: (password) => account.signIn(me.email, password),
    /** This signs out every device, and leads to the sign-in page. */
    async password(password, currentPassword) {
      await account.call('/me/password', { method: 'PUT', body: { password, currentPassword } })
      location.replace('/account/login?changed')
    },
  }
}
