import { demoBills } from '@/domain/bills.js'
import { fresh, sample } from '@/domain/model.js'
import { isLedger, isPreferences, migrateLedger, readLocal, writeLocal } from '@/domain/storage.js'
import type { LedgerData, Preferences, Workspace } from '@/types'

// Everything that reads from this phone's storage or writes to it. Nothing here throws.

export type Read<T> = { value: T; error: string }
export type ReminderState = {
  sent?: string[]
  snooze?: { date: string; until: number; workspace: string } | null
}
/** The ledgers that are only on this phone. */
export type Local = Exclude<Workspace, 'account'>

const isWorkspace = (value: unknown) => ['demo', 'personal', 'account'].includes(value as string)
const isObject = (value: unknown) => !!value && typeof value === 'object'

export const read = <T>(name: string, fallback: T, isValid?: (value: any) => unknown): Read<T> =>
  readLocal(name, fallback, isValid)
export const demoLedger = (): LedgerData => migrateLedger({ ...sample(), bills: demoBills() })
export const readPersonal = (): Read<LedgerData | null> => read('personal', null, isLedger)

export function loadLedger(profile: Local, today: string): Read<LedgerData> {
  const result: Read<LedgerData | null> = read(profile, null, isLedger)
  if (result.value) return { ...result, value: migrateLedger(result.value) }
  const blank = profile === 'demo' && !result.error ? demoLedger() : migrateLedger(fresh(today))
  return { ...result, value: blank }
}

/** What was saved the last time the app was open. */
export function loadAll(today: string) {
  const workspace: Read<Workspace> = read('workspace', 'account', isWorkspace)
  return {
    profile: workspace.value,
    ledger: loadLedger(workspace.value === 'personal' ? 'personal' : 'demo', today),
    personal: readPersonal(),
    prefs: read<Partial<Preferences>>('preferences', {}, isPreferences),
    reminders: read<ReminderState>('reminders', {}, isObject).value,
    error: workspace.error,
  }
}

/** False when the phone could not keep it. */
export function store(name: string, value: unknown) {
  try {
    writeLocal(name, value)
    return true
  } catch {
    return false
  }
}
export function remove(name: string) {
  try {
    localStorage.removeItem('moneymanager:salary:1:' + name)
  } catch {}
}

/** Only a complete ledger ever takes the place of the one that is saved. */
export function storeLedger(profile: Local, ledger: LedgerData) {
  try {
    return isLedger(ledger) && store(profile, ledger)
  } catch {
    return false
  }
}
