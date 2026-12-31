// What somebody reads before they delete their own account, with the same words in both apps.
import { label } from './model.js'
import { keptFor } from './people.js'

export const leavingNotes = [
  { icon: 'signout', text: 'You are signed out everywhere at once, and can’t sign in any more.' },
  {
    icon: 'repeat',
    text: `For ${keptFor} days the person who runs MoneyManager can bring everything back, if you ask them.`,
  },
  { icon: 'trash', text: 'After that, your account and every entry in it are erased for good.' },
  {
    icon: 'lock',
    text: 'The encrypted backups still hold a copy for up to a year. They are only opened if the database is ever lost.',
  },
]
/** The one super admin has to hand that over first. */
export const superNote =
  'MoneyManager always needs a super admin, and that is you. So this account can’t be deleted here. Make somebody else the super admin first, with the command “npm.cmd run superadmin” on your computer. After that this is an ordinary account, and you can delete it like everybody else.'

const longDay = (day) => label(day, { day: 'numeric', month: 'long', year: 'numeric' })
export const leftText = (erasedOn) =>
  `Your account is deleted. Until ${longDay(erasedOn)} it can still be brought back.`

const problems = {
  mail: 'The email could not be sent just now. Try again in a few minutes.',
  limit: 'There were too many codes today. Use the last one, or try again tomorrow.',
}
/** Where the code went, or why it did not. */
export const codeNote = ({ to, problem }) =>
  problem
    ? problems[problem]
    : `The code is on its way to ${to} and works for 10 minutes. Nothing after a minute? Look into the spam folder too.`
