// The shape of everything the app stores. The website saves the same shape, so a backup made on
// one opens on the other. Money is whole paise. Dates are YYYY-MM-DD and times HH:MM, both in India.

export type EntryType = 'expense' | 'income' | 'salary' | 'invest' | 'borrow' | 'repay'

type BillLink = {
  key: string
  series: string
  group: string
  name: string
  original: string
  due: string
}
export type Row = {
  id: string
  type: EntryType
  date: string
  time: string
  amount: number
  note: string
  cat?: string
  /** 0 necessary, 1 moderate, 2 unnecessary */
  level?: number
  /** Counts as a bill, not everyday spending. */
  fixed?: boolean
  loan?: string
  due?: string
  bill?: BillLink
}
export type Category = {
  id: string
  name: string
  level: number
  fixed?: boolean
  archived?: boolean
  icon?: string
  tint?: string
}
export type RankedCategory = Category & { count: number; last: string }
export type Rate = { since: string; salary?: number; payday?: number }
type SpendPlan = { since: string; budget?: number | null; fixed?: number; fixedDay?: number | null }

export type BillChange = { due?: string; amount?: number; skip?: boolean; dismissed?: boolean }
export type Bill = {
  id: string
  group: string
  name: string
  template: number
  /** Months between dues. 0 is once, null is whenever it is refilled. */
  interval: number | null
  variable: boolean
  amount: number | null
  level: number
  lead: number | null
  changes: Record<string, BillChange>
  status: 'active' | 'paused' | 'ended'
  start?: string
  end?: string
  /** The day of the month it aims for, kept through shorter months. */
  anchor?: number | null
  cat?: string
  notes?: string
}
/** One unpaid date of a bill. */
export type BillItem = {
  b: Bill
  original: string
  key: string
  due: string
  amount: number | null
  estimate?: boolean
}
export type BillCard = {
  group: string
  live: Bill | null
  tone: number
  item: BillItem | null
  b: Bill
  paused: boolean
  key: string
}

export type LedgerData = {
  version?: number
  start: string
  opening: number
  rows: Row[]
  rates: Rate[]
  plans: SpendPlan[]
  reviewed: Record<string, boolean>
  reminder: string
  enabled: boolean
  cats: Category[]
  bills: Bill[]
  /** The month whose salary is already part of the opening cash. */
  included?: string | null
}
export type Loan = Row & { rest: number }

export type Summary = Record<EntryType, number> & {
  rows: Row[]
  opening: number
  cash: number
  debt: number
  fixed: number
  everyday: number
  reserved: number
  fixedDue: string
  fixedUnpaid: number
  fixedOver: number
  budget?: number | null
  left: number | null
  dailyLimit: number | null
}
export type Allowance = {
  budget: number
  spent: number
  kept: number
  bills: BillItem[]
  pending: number
  free: number
  from: string
  last: string
  left: number
  daily: number
  payday: string
  untilPayday: boolean
  lastDayOnly: boolean
}

type ChartMode = 'Pace' | 'Money flow' | 'Priority'
export type Preferences = {
  theme?: 'light' | 'dark'
  hidden: boolean
  chart: ChartMode
  dayFirst: boolean
  showDay: boolean
  showInsights: boolean
  exploring?: boolean
  /** Nightly notifications from this phone. */
  notify?: boolean
  version?: number
}
export type Filters = {
  q: string
  bill: string
  type: string
  cat: string
  level: string
  from: string
  to: string
}
/** The days a report covers, and the ones it compares them with. */
export type Period = { from: string; to: string; length: number; prevFrom: string; prevTo: string }
/** Sample data, a ledger that is only on this phone, or the ledger of whoever is signed in. */
export type Workspace = 'demo' | 'personal' | 'account'

export type Role = 'Member' | 'Admin'
export type Me = { id: string; name: string; email: string; phone: string; role: Role; revision?: number }
export type Person = {
  id: string
  name: string
  email: string
  role: Role
  on: boolean
  tint: string
  invited?: boolean
  revision?: number
}
