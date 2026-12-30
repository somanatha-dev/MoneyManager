import type { Account } from './account.js'

export type RecoveryCodes = {
  left: () => Promise<number>
  /** The ones from before stop working. */
  make: () => Promise<string[]>
}
export const recoveryCodesOf: (account: Account, confirm: () => Promise<boolean>) => RecoveryCodes
export const codesLeft: (left: number) => string
export const codesText: (codes: string[], email: string, today: string) => string
