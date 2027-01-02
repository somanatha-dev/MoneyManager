// What is counted about how the app is used. Of everybody the last day on which they used it, because that is part of
// looking after an account. Only of those who said yes, also the last day on which they used each of these parts. Never
// what for, how often or at what time. The server notes what reaches it anyway, so no app sends anything more.

/** `text` stands in the middle of a sentence. "Your privacy" names every one of them. */
export const parts = [
  { id: 'entries', name: 'Entries', icon: 'list', text: 'entries' },
  { id: 'bills', name: 'Bills', icon: 'calendar', text: 'bills' },
  { id: 'check', name: 'Nightly review', icon: 'moon', text: 'the nightly review' },
  { id: 'plan', name: 'Salary and limit', icon: 'wallet', text: 'salary and limit' },
  { id: 'goals', name: 'Goals', icon: 'target', text: 'goals' },
  { id: 'ask', name: 'Assistant', icon: 'spark', text: 'the assistant' },
  { id: 'files', name: 'Reports as files', icon: 'download', text: 'reports as files' },
  { id: 'backup', name: 'Backup', icon: 'box', text: 'the backup' },
]
/** A smaller number of people than this is never shown, because it would say too much about each of them. */
export const fewest = 5

/** Nobody has asked them yet. */
export const isAsked = (prefs) => typeof prefs?.counted === 'boolean'

const list = parts.map(({ text }) => text)
export const partsText = list.slice(0, -1).join(', ') + ' and ' + list.at(-1)

// ---- On Home, until there is an answer

export const countTitle = 'May we count what you use?'
export const countText =
  'It helps to find out which parts are useful, such as bills or goals. Never an amount, an entry or a question.'
export const countYes = 'Yes'
export const countNo = 'No, thanks'
export const countAnswered = (yes) => (yes ? 'Thank you.' : 'Nothing is counted.')

// ---- In "Your privacy"

export const countName = 'Count what I use'
export const countPromise = 'Which parts, never what for'
