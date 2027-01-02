// An account that somebody cannot use for a while. The server and both apps ask here, so they always say the same.
import { label, shift } from './model.js'
import { firstName, keptFor } from './people.js'

/**
 * Suspended: somebody broke the rules. It ends by itself on a day, or when the super admin lifts it, and until then the
 * person can still save their records, ask for a review and delete the account. Locked: somebody else may be in the account.
 * Then nobody gets anything out of it until the owner has chosen a new password with a code from their email.
 */
export const kinds = ['suspended', 'locked']
/** What holds today. On the day itself a suspended account is open again, and nobody has to remember it. */
export const stoppedNow = (stopped, today) =>
  stopped && !(stopped.until && stopped.until <= today) ? stopped : undefined

const longDay = (day) => label(day, { weekday: 'long', day: 'numeric', month: 'long' })
const shortDay = (day) => label(day, { day: 'numeric', month: 'long' })

// ---- For the super admin

export const stopChoices = (today) => [
  { name: '1 day', until: shift(today, 1) },
  { name: '7 days', until: shift(today, 7) },
  { name: '30 days', until: shift(today, 30) },
  { name: 'Until I lift it' },
]
export const longestWords = 300
export const longestReview = 500
export const stopNotes = (name) => ({
  suspended: `${firstName(name)} is signed out everywhere and reads why. Saving their records, asking you for a review and deleting the account still work. Nothing is lost.`,
  locked: `For a stolen phone, or a password that somebody else knows. ${firstName(name)} is signed out everywhere and gets back in with a code by email and a new password.`,
})
/** Codes only go to an address that its owner has confirmed. */
export const lockHint = ({ name, email, verified }) =>
  verified === false
    ? `${email} is not confirmed yet, so no code goes there. Then only you can unlock the account of ${firstName(name)}.`
    : ''
export const stoppedText = ({ kind, words }, name) =>
  kind === 'locked'
    ? `${firstName(name)} gets back in with a code by email and a new password.`
    : words || 'You gave no reason.'
/** Above what the person wrote about it. */
export const reviewLine = ({ name, stopped: { review } }) => `${firstName(name)} wrote on ${shortDay(review.at.slice(0, 10))}`
export const liftWords = { suspended: 'Lift it', locked: 'Unlock' }
/** After a tap. Without `kind` the account is open again. */
export function stoppedToast(name, { kind, until }) {
  const who = firstName(name)
  if (!kind) return `${who} can sign in again.`
  return kind === 'locked' ? `${who}’s account is locked.` : `${who} is suspended${until ? ' until ' + shortDay(until) : ''}.`
}
/** One line for the history. */
export const stoppedDetail = ({ until, words }) =>
  [until && 'Until ' + shortDay(until), words && `“${words}”`].filter(Boolean).join('. ')

// ---- For the person

export const lockedText = (canGetCode) =>
  'This account is locked, because somebody else may have got into it. ' +
  (canGetCode
    ? 'Choose “Forgot your password?”. A code goes to your email, and with a new password everything is open again.'
    : 'Ask the person who runs MoneyManager to unlock it.')
/** What signing in says. An older app shows only this. */
export const suspendedText = ({ until, words }) =>
  [`This account is suspended${until ? ' until ' + longDay(until) : ''}.`, words].filter(Boolean).join(' ')

export const pausedTitle = 'Your account is suspended'
/** With a day in words, or nothing. */
export const pausedUntilDay = (day) =>
  day ? `Until ${day}. On that day you can sign in again.` : 'Until the person who runs MoneyManager lifts it.'
export const pausedUntil = ({ until }) => pausedUntilDay(until && longDay(until))
export const noReason = 'No reason was given. You can ask for a review.'
export const pausedWhy = ({ words }) => words || noReason
export const pausedCalm = 'Everything you saved is still here, and nobody else can see it.'
export const backupName = 'Save my records'
export const backupText = 'A file with every entry, to keep or to restore later'
export const reviewName = 'Ask for a review'
export const reviewText = 'Write once to the person who runs MoneyManager'
export const reviewHint = `Say in a few words why it should be lifted. Up to ${longestReview} letters, and only once.`
export const reviewSent = 'Your message is sent. Sign in here later to see what was decided.'
/** What they wrote already. */
export const reviewAsked = (text) => `You wrote: “${text}”`
export const leaveName = 'Delete my account'
/** Asked once more, with the password. */
export const leaveText = `It closes at once. For ${keptFor} days it can still be brought back, and then everything in it is erased for good.`

/**
 * What a suspended person can still do. They have no session: `ticket` came with the answer to the right password, and
 * opens these three things for half an hour. `request` asks the server.
 */
export const pausedActions = (request, ticket) => {
  const ask = (path, body) => request('/auth/stopped/' + path, { method: 'POST', body: { ticket, ...body } })
  return {
    /** All their records, as the page "Backup" saves them. */
    backup: () => ask('backup'),
    review: async (text) => void (await ask('review', { text })),
    /** Gives back the day on which everything is erased for good. */
    leave: async (password) => (await ask('leave', { password })).data.erasedOn,
  }
}
