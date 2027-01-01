import type { Http } from '@/features/assistant/useAssistant.js'
import type { Answer, Options } from '@/lib/api'
import type { LedgerData, Me, Person, Preferences } from '@/types'
import type { Command } from './commands.js'
import type { News } from './sync.js'

/** A change that is on this device and not yet confirmed by the server. */
type Waiting = {
  /** The server saves each key once, however often it arrives. */
  key: string
  command: Command
  news: News
  message: string
  /** What it was sent after. Sending it again must say the same. */
  revision?: number
}
/** What the server remembers for every device of a person. */
export type SharedPrefs = Partial<Pick<Preferences, 'chart' | 'dayFirst' | 'showDay' | 'showInsights' | 'reports'>>

export type AccountState = {
  /** Nobody while signed out. */
  me: Me | null
  people: Person[]
  prefs: SharedPrefs
  /** What is on screen: the ledger from the server, with everything that still waits. */
  db: LedgerData | null
  /** The server has answered at least once, so no ledger really means there is none. */
  loaded: boolean
  /** Counts the changes that the server has saved. */
  revision: number
  waiting: Waiting[]
  offline: boolean
  /** Why a change was not saved after all. */
  problem: string
  /** Whoever was here has just deleted their account. It is the day on which it is erased for good. */
  closed: string
}

type Request = <T = any>(path: string, options?: Options) => Promise<Answer<T>>
/** `write` says whether it was kept. */
export type Disk = {
  read: (name: string, isValid?: (value: any) => unknown) => any
  write: (name: string, value: unknown) => boolean
  remove: (name: string) => void
}
export type Secret = { read: () => string | null; write: (value: string) => void; remove: () => void }

/** Where a code went, and in how many seconds the next one can be sent. With `problem` it did not go anywhere. */
export type CodeSent = { to: string; wait: number; problem?: 'limit' | 'mail' }
/** The password was right. `spare` says whether there are codes on paper. */
export type CodeStep = CodeSent & { step: 'code'; ticket: string; spare: boolean }
export type Account = {
  get: () => AccountState
  subscribe: (listener: () => void) => () => void
  lastEmail: () => string
  call: Request
  update: (change: Partial<Pick<AccountState, 'me' | 'people' | 'problem'>>) => void
  sync: (look?: boolean) => Promise<void>
  look: (still?: boolean) => Promise<unknown>
  flush: () => void
  /** Gives back something when this device still needs a code. */
  signIn: (email: string, password: string) => Promise<CodeStep | undefined>
  enterCode: (ticket: string, code: string, email?: string) => Promise<void>
  /** Goes on with what signing in gave. */
  enter: (data: SignedIn) => void
  sendCodeAgain: (ticket: string) => Promise<CodeSent>
  /** Proves that it is still the same person. It never needs a code. */
  confirm: (password: string) => Promise<unknown>
  /** `proof` is what the right code for a forgotten password gave. */
  resetPassword: (proof: string, password: string, email?: string) => Promise<void>
  begin: (answer: Answer<any>) => Promise<void>
  signOut: () => void
  /** Forgets the copy on this device and brings a new one. What waits is kept. */
  startAgain: () => void
  /** Takes the place of the password that somebody else chose. */
  choosePassword: (password: string) => Promise<void>
  changePassword: (password: string, currentPassword: string) => Promise<void>
  /** Deletes the account. Gives back something when that also takes a code. */
  closeAccount: (password: string, code?: string) => Promise<CodeSent | undefined>
  loadPeople: () => Promise<void>
  /** Gives back the key of the change, or nothing if this device is full. */
  save: (command: Command, next: LedgerData, message?: string, undone?: () => void) => string
  undo: (key: string, after?: LedgerData, before?: LedgerData) => void
  changePrefs: (change: SharedPrefs) => void
  restore: (ledger: LedgerData) => Promise<string>
}

/** The server has decided, so sending the same again would not help. */
export const isRefused: (error: { status?: number }) => boolean
/** How a phone says which one it is, and remembers the key it gets for the next time. */
type DeviceIs = {
  about: (email?: string) => { name: string; key?: string }
  keep: (key: string, email?: string) => void
}
/** What the server gives a phone that has signed in. */
export type SignedIn = { me: Me; token?: string; device?: string; step?: undefined }
export function createDoor(options: { request: Request; device?: DeviceIs }): {
  signIn: (email: string, password: string) => Promise<SignedIn | CodeStep>
  enterCode: (ticket: string, code: string, email?: string) => Promise<SignedIn>
  sendCodeAgain: (ticket: string) => Promise<CodeSent>
  resetPassword: (proof: string, password: string, email?: string) => Promise<unknown>
}
export function createAccount(options: {
  request: Request
  secret?: Secret
  disk?: Disk
  queue?: Disk
  device?: DeviceIs
  /** Whose account it is, on a device that holds several. */
  owner?: Pick<Me, 'id' | 'name' | 'email' | 'role'>
}): Account
export function withPassword<T>(task: () => Promise<T>, confirm: () => Promise<boolean>): Promise<T>
export function httpFor(account: Account): Http
