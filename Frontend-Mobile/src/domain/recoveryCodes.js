// Ten codes on paper for the super admin. Each opens the account once when no email comes.
import { withPassword } from './account.js'
import { label } from './model.js'

/** `confirm` asks for the password again when it was typed too long ago. */
export const recoveryCodesOf = (account, confirm) => ({
  left: async () => (await account.call('/me/recovery-codes')).data.left,
  /** The ones from before stop working. The server cannot show them a second time. */
  make: async () =>
    (await withPassword(() => account.call('/me/recovery-codes', { method: 'POST' }), confirm)).data.codes,
})

export const codesLeft = (left) =>
  left === 0 ? 'You have none yet.' : left === 1 ? 'One of them is left.' : left + ' of them are left.'
/** What goes on the paper. */
export const codesText = (codes, email, today) =>
  [
    'MoneyManager, recovery codes',
    `${email}, made on ${label(today, { day: 'numeric', month: 'long', year: 'numeric' })}`,
    '',
    ...codes.map((code, i) => String(i + 1).padStart(2) + '  ' + code),
    '',
    'When signing in asks for a code and no email comes, choose "Use a recovery code". Each one works once, and only',
    'together with your password. Keep this paper where you keep other important papers.',
  ].join('\n')
