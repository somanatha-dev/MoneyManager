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
export type Plan = { since: string; budget?: number | null; fixed?: number; fixedDay?: number | null }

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

/** Something to save for. The money stays part of the cash balance until it is spent. */
export type Goal = {
  id: string
  name: string
  target: number
  monthly: number
  saved: number
  /** The last month in which something was put aside. */
  last?: string
  done?: boolean
}
/** Which category to suggest for these words, because the person asked to remember it. */
export type Hint = { id: string; words: string; cat: string }

export type LedgerData = {
  version?: number
  start: string
  opening: number
  rows: Row[]
  rates: Rate[]
  plans: Plan[]
  reviewed: Record<string, boolean>
  reminder: string
  enabled: boolean
  cats: Category[]
  bills: Bill[]
  goals?: Goal[]
  hints?: Hint[]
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
/** What there really is until the next salary, without what bills, loans and goals already need. */
export type MoneyLeft = {
  cash: number
  bills: number
  loans: number
  goals: number
  free: number
  until: string
  left: number
  /** This month's salary has not come yet, and can come any day. */
  late: boolean
  daily: number
}
export type Allowance = {
  budget: number
  spent: number
  /** The part of the limit for the days before somebody started, in the month they did. */
  before: number
  kept: number
  bills: BillItem[]
  pending: number
  free: number
  from: string
  last: string
  left: number
  byLimit: number
  /** Null when nobody has said how much money there is. */
  money: MoneyLeft | null
  /** The money decides, not the limit. */
  isShort: boolean
  daily: number
  payday: string
  untilPayday: boolean
  lastDayOnly: boolean
}

type ChartMode = 'Pace' | 'Money flow' | 'Priority'
export type Preferences = {
  /** Light, as long as nobody chose another. With `phone` it changes together with the phone. */
  theme?: 'light' | 'dark' | 'phone'
  hidden: boolean
  chart: ChartMode
  dayFirst: boolean
  showDay: boolean
  showInsights: boolean
  /** Whether error reports may be sent. They are, until somebody switches them off. */
  reports?: boolean
  /** Whether it may be counted which parts of the app they use. Nothing until they were asked. */
  counted?: boolean
  /** Nightly notifications from this phone. */
  notify?: boolean
  version?: number
}
/** "over" leaves out the exact amount, and "atLeast" includes it. */
export type Limits = { over?: number; atLeast?: number; under?: number; atMost?: number }
export type Filters = Limits & {
  q: string
  bill: string
  type: string
  cat: string
  level: string | number
  from: string
  to: string
  cats?: string[]
  /** Bills only, or everyday spending only. */
  fixed?: boolean
}
/** The days a report covers, and the ones it compares them with. */
export type Period = { from: string; to: string; length: number; prevFrom: string; prevTo: string }
export type Role = 'Member' | 'Super admin'
/** Another email address that the super admin entered. Without an answer it counts from then on, if nobody uses the account. */
export type Moving = { email: string; from: string }
export type Me = {
  id: string
  name: string
  email: string
  phone: string
  role: Role
  revision?: number
  /** Whether they have opened the link that was sent to their address. */
  verified?: boolean
  /** Signed in with a password that somebody else chose. Nothing opens until they chose their own. */
  temporary?: boolean
  moving?: Moving
}
export type Person = {
  id: string
  name: string
  email: string
  phone: string
  role: Role
  on: boolean
  tint: string
  /** Has never signed in. */
  invited?: boolean
  temporary?: boolean
  /** Its owner has confirmed the email. */
  verified?: boolean
  /** Still has a phone with version 1, although there is a newer one. */
  oldApp?: boolean
  moving?: Moving
  /** Nobody can use the account for a while. */
  stopped?: Stopped
  /** The last day on which they used the app, on how many devices they are signed in, and the version of their app. */
  seen?: string
  devices?: number
  app?: string
  /** The account is deleted, and everything in it is erased on this day. */
  erasedOn?: string
  revision?: number
}
/** Why, until when, and what the person wrote about it. */
export type Stopped = {
  kind: 'suspended' | 'locked'
  since: string
  until?: string
  words?: string
  review?: { text: string; at: string }
}
/** Something the super admin did with an account. Nobody in `by` means you did it. `detail` says what exactly. */
export type PersonEvent = { id: string; by: string; name: string; action: string; at: string; detail?: string }
