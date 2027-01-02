// The page "Your privacy", with the same words in both apps. Whoever changes what is kept or sent changes them here too.
import { fewest, partsText } from './counted.js'
import { keptFor } from './people.js'

export const privacy = [
  {
    icon: 'wallet',
    title: 'What is kept',
    text: 'Your entries, bills, categories, goals and plan, and your name, email and mobile number. Your password is kept in a form that nobody can read. The records are in a database at MongoDB Atlas, the server runs at Render, and emails go out through Brevo.',
  },
  {
    icon: 'user',
    title: 'Who sees what',
    text: 'Nobody sees your money in the app, not even the person who runs MoneyManager. That person sees your name, email and mobile number, whether you can sign in, the last day on which you used the app, with which version and on how many devices, how often you used AI or made a report, and what broke for you, and can suspend or lock an account. Nobody else can choose your password or put another email address into your account. Only the person who runs MoneyManager could open its database and the encrypted backups.',
  },
  {
    icon: 'phone',
    title: 'On your devices',
    text: 'The phone app keeps a copy of your entries, so that it opens at once. Signing out deletes it. Each account on a phone has its own copy and its own app lock. The website keeps no entries, only the names and emails of the accounts you signed in to there, until you sign out. “Your devices” knows the kind of phone or browser and when it was last used, and never where you are.',
  },
  {
    icon: 'spark',
    title: 'What goes to AI',
    text: 'Nothing, until you switch it on under “Assistant”. Then your questions, some of the words you type and your totals go to Groq, but never your list of entries. The same goes for the words of a report under “Export”. Your name, the names of people you borrowed from, and account and phone numbers are taken out first.',
  },
  {
    icon: 'people',
    title: 'What is counted',
    text: `Nothing, until you say yes. Then the last day on which you used each part is kept: ${partsText}. Never what you entered, how often or at what time. The person who runs MoneyManager only sees how many people use a part, and no number below ${fewest}. Saying no deletes it at once. How many people use the app on a day is known without names.`,
  },
  {
    icon: 'alert',
    title: 'What an error report says',
    text: 'What broke and on which page, your name, and the version and kind of your phone or browser. Never an amount, an entry or what you typed. If you add a few words about it yourself, they are sent without numbers. Only the person who runs MoneyManager reads it, and it is deleted after 90 days.',
  },
  {
    icon: 'download',
    title: 'How to leave',
    text: `Save your records under “Backup” first. Then choose “Delete my account” in your profile. The person who runs MoneyManager can bring it back for ${keptFor} days. After that everything is erased for good, and the encrypted backups lose it within a year.`,
  },
]
export const reportsPromise = 'What broke, never your money'
/** Above what the super admin did, for the super admin. */
export const changesNote =
  'Kept for a year. Of what people do themselves it only shows when they delete their account, say yes or no to a new address, or ask for a review.'
/** Leads to the list of what was done with one's own account. */
export const historyName = 'What was done with your account'
export const historyText = 'Everything somebody else changed, for a year'
export const historyNote =
  'What the person who runs MoneyManager did with your account, kept for a year. Your entries and what you do with them are never in such a list, and nobody can delete a line from it.'
