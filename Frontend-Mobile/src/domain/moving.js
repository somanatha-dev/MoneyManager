// A new email address for an account that somebody uses. Whoever reads that inbox can choose a new password, so only the
// owner of the account decides. The server and both apps ask here, so they always say the same.
import { label, twelve } from './model.js'
import { firstName } from './people.js'

/** So many days in a row nobody may have used the account before a new address counts without an answer. */
export const quietDays = 7

/** Whether codes shall go to the address that is there already, which nobody has confirmed. */
const isSame = ({ email, moving }) => email === moving.email
const moment = (at) =>
  label(at.slice(0, 10), { weekday: 'long', day: 'numeric', month: 'long' }) + ', ' + twelve(at.slice(11, 16))

// ---- For the owner of the account

export const askTitle = (me) => (isSame(me) ? 'Is this your email address?' : 'Is this your new email address?')
export const askShort = 'It counts once you say yes'
/** What a yes means, before and after the address itself. */
export const askText = (me) => [
  isSame(me)
    ? 'The person who runs MoneyManager wants codes for a new password to go to the address of your account:'
    : 'The person who runs MoneyManager entered a new address for your account:',
  (isSame(me) ? '' : `You would sign in with it, and no longer with ${me.email}. `) +
    'Whoever reads that inbox can choose a new password and see everything in your account. So only say yes if it is yours.',
]
export const askNote = 'While you use MoneyManager, nothing changes without your answer.'
export const answered = (agree) => (agree ? 'Your email address is saved.' : 'Stopped. Everything stays as it was.')

// ---- For the super admin

/** What happens with a new address in the form with the details of somebody. */
export const moveHint = (person) =>
  person.invited
    ? 'They sign in with it, so tell them if you change it.'
    : `${firstName(person.name)} has to say yes to a new address on a device that is signed in. Without an answer it counts after ${quietDays} days in which nobody uses the account.`
export const waitingTitle = ({ email, moving }) =>
  isSame({ email, moving }) ? 'Codes shall go to this address' : 'New email address'
export const waitingText = ({ name, moving }) =>
  `Waits for a yes from ${firstName(name)}. If nobody uses the account until then, it counts from ${moment(moving.from)}.`

/** What somebody can do who forgot their password, as the super admin tells them. */
export function forgotText({ name, email, verified }) {
  const first = firstName(name)
  return verified === false
    ? `Only ${first} can choose a new password, with a code by email. Nobody has confirmed ${email} yet, so no code goes there.`
    : `Only ${first} can choose a new password. “Forgot your password?” on the sign-in page sends a code to ${email}.`
}
export const allowText = ({ name }) =>
  `You can let codes go there. Then ${firstName(name)} has to say yes on a device that is signed in. Without an answer it counts after ${quietDays} days in which nobody uses the account.`
export const lostText = ({ name }) =>
  `If ${firstName(name)} can’t read that inbox any more, enter another address under Details.`

/** What the owner does with `account`, from createAccount. */
export const movingOf = (account) => ({
  /** Says yes or no to the address that was shown. */
  async answer(agree) {
    const { email } = account.get().me.moving
    const { data } = await account.call('/me/address', { method: 'PUT', body: { email, agree } })
    account.update({ me: data })
  },
  /** What was done with this account. */
  history: async () => (await account.call('/me/history')).data.events,
})
