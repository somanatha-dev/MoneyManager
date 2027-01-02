// Your own details, and the people the super admin looks after.
import { withPassword } from '../domain/account.js'
import { peopleOf } from '../domain/accounts.js'
import { devicesOf } from '../domain/devices.js'
import { exportsOf } from '../domain/exports.js'
import { movingOf } from '../domain/moving.js'
import { recoveryCodesOf } from '../domain/recoveryCodes.js'
import { account, closeAccount, overview, reports, rules, signOut } from './session.js'

/** `confirm` asks for the password again, and `warn` shows a problem. Everything else throws what went wrong. */
export function accountsOf({ me, people }, { confirm, warn }) {
  return {
    ...peopleOf(account, confirm),
    devices: devicesOf(account),
    address: movingOf(account),
    reports,
    rules,
    overview,
    recoveryCodes: recoveryCodesOf(account, confirm),
    exports: exportsOf(account, confirm),
    me,
    people,
    signOut: () => signOut().catch(warn),
    async edit({ name, phone, email }) {
      const headers = { 'If-Match': '"' + me.revision + '"' }
      const body = { name, phone }
      const { data } = await withPassword(() => account.call('/me', { method: 'PATCH', body, headers }), confirm)
      account.update({ me: data })
      const address = email.trim().toLowerCase()
      if (address === me.email) return true
      // The page over there asks for it again, so it is filled in already.
      sessionStorage.setItem('moneymanager:email', address)
      location.assign('/account/email')
      return false
    },
    /** Sends a link to the address in the account. Codes for a forgotten password only go to a confirmed one. */
    confirmEmail: (currentPassword) =>
      account.call('/me/email-verifications', { method: 'POST', body: { email: me.email, currentPassword } }),
    /** Proves that it is still the same person. */
    confirm: account.confirm,
    /** Deletes the account and leads to the sign-in page, or gives back something when it also takes a code. */
    leave: closeAccount,
    /** This signs out every device, and leads to the sign-in page. */
    async password(password, currentPassword) {
      await account.call('/me/password', { method: 'PUT', body: { password, currentPassword } })
      location.replace('/account/login?changed')
    },
  }
}
