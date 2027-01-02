import { withPassword, type AccountState, type CodeStep } from '@/domain/account.js'
import { peopleOf, type PeopleActions } from '@/domain/accounts.js'
import { devicesOf, type DeviceActions } from '@/domain/devices.js'
import { exportsOf, type Exports } from '@/domain/exports.js'
import { movingOf, type AddressActions } from '@/domain/moving.js'
import type { OverviewStore } from '@/domain/overview.js'
import { recoveryCodesOf, type RecoveryCodes } from '@/domain/recoveryCodes.js'
import type { Reports } from '@/domain/reports.js'
import type { RulesStore } from '@/domain/rules.js'
import type { Me, Person } from '@/types'
import { account } from './account'
import { releases } from './release'
import { overview, reports, rules } from './reporter'

/** Who is signed in, and the accounts the super admin looks after. Each action throws what went wrong. */
export type Accounts = PeopleActions & {
  me: Me
  people: Person[]
  /** Nobody is signed in, or they still have to choose a password of their own. */
  signedOut: boolean
  /** Gives back something when this phone still needs a code. */
  signIn: (email: string, password: string) => Promise<CodeStep | undefined>
  enterCode: (ticket: string, code: string) => Promise<void>
  /** Proves that it is still the same person. */
  confirm: (password: string) => Promise<unknown>
  choosePassword: (password: string) => Promise<void>
  edit: (me: Me) => Promise<void>
  changePassword: (password: string, current: string) => Promise<void>
  /** Sends a link to the address in the account. Codes for a forgotten password only go to a confirmed one. */
  confirmEmail: (current: string) => Promise<unknown>
  devices: DeviceActions
  /** Another address that waits for an answer, and what was done with this account. */
  address: AddressActions
  /** What broke for others. Only the super admin may read it. */
  reports: Reports
  /** What people can use, and how often. Only for the super admin as well. */
  rules: RulesStore
  /** How the service is doing, in totals. Only for the super admin as well. */
  overview: OverviewStore
  /** Codes on paper, for the super admin only. */
  recoveryCodes: RecoveryCodes
  /** Reports as files. */
  exports: Exports
}

const nobody: Me = { id: '', name: '', email: '', phone: '', role: 'Member' }

/** The accounts on the server. `confirm` asks for the password again, which looking after people needs. */
export function accountsOf({ me, people }: AccountState, confirm: () => Promise<boolean>): Accounts {
  return {
    ...peopleOf(account, confirm),
    devices: devicesOf(account),
    address: movingOf(account),
    reports,
    rules,
    overview,
    recoveryCodes: recoveryCodesOf(account, confirm),
    exports: exportsOf(account, confirm),
    me: me ?? nobody,
    people,
    signedOut: !me || !!me.temporary,
    async signIn(email, password) {
      try {
        return await account.signIn(email, password)
      } catch (error) {
        // The server no longer lets this version in. Then the page that says where to get the new one is due.
        if ((error as { code?: string }).code === 'UPDATE_APP') void releases.ask(true)
        throw error
      }
    },
    enterCode: account.enterCode,
    confirm: account.confirm,
    choosePassword: account.choosePassword,
    async edit({ name, phone }) {
      const headers = { 'If-Match': `"${me!.revision}"` }
      const change = { method: 'PATCH', body: { name, phone }, headers }
      const { data } = await withPassword(() => account.call<Me>('/me', change), confirm)
      account.update({ me: data })
    },
    changePassword: account.changePassword,
    confirmEmail: (currentPassword) =>
      account.call('/me/email-verifications', { method: 'POST', body: { email: me!.email, currentPassword } }),
  }
}
