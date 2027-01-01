import { createContext, use, type ReactNode } from 'react'
import type { CodeSent } from '@/domain/account.js'
import type { Command } from '@/domain/commands.js'
import type { EvidenceFilter } from '@/domain/evidence.js'
import type { searchFor } from '@/domain/filters.js'
import type { Scope } from '@/features/assistant/types'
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
  RankedCategory,
  Rate,
  Row,
  Summary,
} from '@/types'

export type View = 'Home' | 'Activity' | 'Plan' | 'Reports' | 'Bills' | 'Profile' | 'People' | 'Health' | 'You'
export type Toast = {
  message: string
  /** Shows a button that takes it back. */
  undo?: () => void
  /** Something did not work. */
  problem?: boolean
}

/** What the assistant adds to the app's own screens. Each is empty while it is switched off. */
export type Assist = {
  sheet: (sheet: SheetOf<'assist'>) => ReactNode
  /** What stands out this month, or `usual` when nothing does. */
  home: (usual: ReactNode) => ReactNode
  /** What AI noticed this month. */
  noticed?: ReactNode
  plan: ReactNode
  bills: ReactNode
  /** An icon in the header of a new entry. */
  describe: ReactNode
  describeBills: ReactNode
  activity: (view: { rows: Row[]; from: string; to: string; filters: Filters }) => ReactNode
  /** `scope` is what a card shows apart from the days it covers. */
  reports: (view: { period: Pick<Period, 'from' | 'to'>; rows: Row[]; scope?: EvidenceFilter }) => ReactNode
  /** Below the note of an entry: a category for it, or an offer to remember the one that was chosen. */
  suggest: (view: { note: string; cat: string; select: (cat: Category) => void }) => ReactNode
  /** A category for the words someone typed. */
  guess?: (view: { text: string; found: RankedCategory[]; choose: (cat: Category) => void }) => ReactNode
  /** Below the name of a new category: an icon that AI chooses. */
  icon?: (view: { name: string; shown: string; byItself: boolean; choose: (icon: string) => void }) => ReactNode
  /** What AI notices in the days of a report. */
  insights?: (view: Pick<Period, 'from' | 'to'>) => ReactNode
  /** Above the results of a search. `found` is what the sentence meant, if it was one. */
  search?: (view: { text: string; found: ReturnType<typeof searchFor>; rows: Row[] }) => ReactNode
  /** What may be missing or saved twice on a day. */
  day?: (day: string) => ReactNode
  settings?: () => void
}

/**
 * Shows a change and sends it in the background. `command` tells the server the same. `undone` is called if it is
 * taken back later.
 */
export type SaveLedger = (next: LedgerData, message: string, command: Command, undone?: () => void) => boolean

export type AppState = {
  assist: Assist | null
  db: LedgerData
  data: Summary
  items: BillItem[]
  month: string
  date: string
  today: string
  time: string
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
  /** The account that runs MoneyManager is signed in. It has pages of its own, and no money. */
  control: boolean
  /** False for an account that has not entered its first numbers. */
  started: boolean
  /** Changes that have not reached the server yet. */
  unsent: number
  fmt: (paise: number, credit?: boolean) => string
  /** Opens the chat, with a question to answer or with what is on the screen as its subject. */
  ask: ((question?: string, scope?: Scope) => void) | null
  add: (options?: { date?: string; cat?: string; type?: string; loan?: string }) => void
  start: (next: LedgerData) => void
  open: OpenSheetFn
  close: (count?: number) => void
  reveal: (next: SheetOf<'reveal'>['next']) => void
  save: SaveLedger
  /** Puts another ledger in the place of this one, and says so. Throws what went wrong. */
  restore: (ledger: LedgerData, message?: string) => Promise<void>
  changePrefs: (change: Partial<Preferences>) => void
  /** No theme follows the phone. `from` is where on the screen it was pressed: the colours spread from there. */
  setTheme: (theme: Scheme | undefined, from?: Point) => void
  /** Opens a sheet that asks for the password, and says whether it was right. */
  askPassword: () => Promise<boolean>
  signOut: () => void
  /** Deletes the account of whoever is signed in. Gives back something when that also takes a code. */
  leave: (password: string, code?: string) => Promise<CodeSent | undefined>
  goMonth: (month: string) => void
  selectDay: (day: string) => void
  navigate: (view: View, source?: string | null) => void
  setFilters: (filters: Filters) => void
  /** Opens Activity with these filters, in the month they are about. */
  showEntries: (filters: Filters) => void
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
export { initialFilters } from '@/domain/filters.js'
