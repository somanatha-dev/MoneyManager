import { createContext, use, type ReactNode } from 'react'
import type { Command } from '@/domain/commands.js'
import type { Accounts } from './accounts'
import type { OpenSheetFn, SheetOf } from './sheets'
import type { Scheme } from '@/theme/palette'
import type { Point } from '@/theme/turn'
import type {
  BillItem,
  Category,
  Filters,
  LedgerData,
  Period,
  Preferences,
  Rate,
  Row,
  Summary,
  Workspace,
} from '@/types'

export type View = 'Home' | 'Activity' | 'Plan' | 'Reports' | 'Bills' | 'Profile' | 'People'
export type Toast = {
  message: string
  /** What Undo puts back after a saved change. */
  previous?: LedgerData | null
  /** What Undo does for anything that is not the ledger. */
  undo?: () => void
  /** Something did not work. */
  problem?: boolean
}

/** What the assistant preview adds to the app's own screens. Each is empty while it is switched off. */
export type Assist = {
  sheet: (options: SheetOf<'preview'>) => ReactNode
  home: ReactNode
  plan: ReactNode
  bills: ReactNode
  describe: ReactNode
  activity: (rows: Row[], from: string, to: string) => ReactNode
  reports: (view: { period: Pick<Period, 'from' | 'to'>; rows: Row[] }) => ReactNode
  suggest: (view: { note: string; cat: string; select: (cat: Category) => void }) => ReactNode
}

/**
 * Shows a change and keeps it. `command` tells the server the same: a change that only sample data can have
 * says 'sample', and one that cannot be undone has none.
 */
export type SaveLedger = (next: LedgerData, message: string, command: Command | 'sample' | null) => boolean

export type AppState = {
  assist: Assist | null
  /** Changes when the figures come from somewhere else, so screens start over. */
  workspace: string
  db: LedgerData
  data: Summary
  items: BillItem[]
  month: string
  date: string
  today: string
  real: string
  time: string
  demo: boolean
  prefs: Preferences
  scheme: Scheme
  filters: Filters
  /** Set by a link into Reports. Each visit gets a new object, so it scrolls again. */
  reportFrom: { section: string } | null
  error: string
  warning: string
  /** Good to know, and nothing is wrong. */
  notice: string
  rate: Partial<Rate>
  payDate: string
  salaryDue: boolean
  accounts: Accounts
  /** Whose figures `begin` opens: those of an account, or those that are only on this phone. */
  own: 'account' | 'phone' | null
  /** What is saved on this phone and in no account. */
  onPhone: LedgerData | null
  /** False for an account that has not entered its first numbers. */
  started: boolean
  /** Changes that have not reached the server yet. */
  unsent: number
  fmt: (paise: number, credit?: boolean) => string
  ask: ((question?: string) => void) | null
  add: (options?: { date?: string; cat?: string; type?: string; loan?: string }) => void
  begin: () => void
  start: (next: LedgerData) => void
  open: OpenSheetFn
  close: (count?: number) => void
  reveal: (next: SheetOf<'reveal'>['next']) => void
  save: SaveLedger
  /** Puts another ledger in the place of this one. Throws what went wrong. */
  restore: (ledger: LedgerData) => Promise<void>
  resetDemo: () => void
  changePrefs: (change: Partial<Preferences>) => void
  /** No theme follows the phone. `from` is where on the screen it was pressed: the colours spread from there. */
  setTheme: (theme: Scheme | undefined, from?: Point) => void
  signOut: () => void
  switchProfile: (next: Workspace) => void
  goMonth: (month: string) => void
  selectDay: (day: string) => void
  navigate: (view: View, source?: string | null) => void
  setFilters: (filters: Filters) => void
  setToast: (toast: Toast | null) => void
  snooze: (day: string) => void
}

export const AppContext = createContext<AppState | null>(null)

export function useApp() {
  const app = use(AppContext)
  if (!app) throw new Error('useApp needs AppProvider above it.')
  return app
}

// The toast is kept apart, so showing one does not redraw the screen behind it.
export const ToastContext = createContext<Toast | null>(null)

export const homeDefaults = { chart: 'Pace', dayFirst: false, showDay: true, showInsights: true } as const
export const chartModes = ['Pace', 'Money flow', 'Priority'] as const
export const initialFilters: Filters = { q: '', bill: '', type: '', cat: '', level: '', from: '', to: '' }
