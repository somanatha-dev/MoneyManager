import { isLedger, isPreferences, migrateLedger, readLocal, writeLocal } from '@/domain/storage.js'
import type { LedgerData, Preferences } from '@/types'

// Everything that reads from this phone's storage or writes to it. Nothing here throws.

type Read<T> = { value: T; error: string }
export type ReminderState = {
  sent?: string[]
  /** `who` is whose review it was. */
  snooze?: { date: string; until: number; who: string } | null
}
/** What belongs to this phone and not to the account. */
type PhonePrefs = Partial<Pick<Preferences, 'theme' | 'hidden' | 'notify'>>

const isObject = (value: unknown) => !!value && typeof value === 'object'

const read = <T>(name: string, fallback: T, isValid?: (value: any) => unknown): Read<T> =>
  readLocal(name, fallback, isValid)

/** False when the phone could not keep it. */
export function store(name: string, value: unknown) {
  try {
    writeLocal(name, value)
    return true
  } catch {
    return false
  }
}
function remove(name: string) {
  try {
    localStorage.removeItem('moneymanager:salary:1:' + name)
  } catch {}
}

/** Where the account keeps its copy. See account.js. */
export const disk = {
  read: (name: string, isValid?: (value: any) => unknown) => read<any>(name, null, isValid).value,
  write: store,
  remove,
}

/** What this phone remembers apart from the account. */
export function loadPhone() {
  // Earlier versions kept made-up figures and people here.
  for (const name of ['demo', 'accounts', 'workspace']) remove(name)
  const { value, error } = read<Partial<Preferences>>('preferences', {}, isPreferences)
  const prefs: PhonePrefs = { theme: value.theme, hidden: value.hidden, notify: value.notify }
  return { prefs, error }
}
/** Light, unless somebody chose something else. `phone` is how the phone looks. */
export const schemeOf = (theme: Preferences['theme'], phone: unknown): 'light' | 'dark' =>
  (theme === 'phone' ? phone : theme) === 'dark' ? 'dark' : 'light'
/** Which nights an account was asked about already. */
export const loadReminders = (who: string): ReminderState =>
  who
    ? (read<ReminderState | null>('reminders.' + who, null, isObject).value ?? read('reminders', {}, isObject).value)
    : {}

/** Before there were accounts, entries could be kept on the phone itself. They can move into the account. */
export function onThisPhone(): LedgerData | null {
  const { value } = read<LedgerData | null>('personal', null, isLedger)
  return value?.rows.length ? migrateLedger(value) : null
}
