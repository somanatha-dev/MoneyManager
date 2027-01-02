import { createContext, isValidElement, use, useState, type Dispatch, type SetStateAction } from 'react'
import { Keyboard } from 'react-native'
import { showSheet } from '@/lib/shown'
import type { AssistantView } from '@/features/assistant/types'
import type { Bill, BillItem, Category, Row } from '@/types'

type DateChoice = {
  title: string
  value: string
  min?: string
  max?: string
  optional?: boolean
  choose: (day: string) => void
}
type TimeChoice = { title: string; value: string; choose: (time: string) => void }
export type Option = { value: string; title: string; text?: string }
type ListChoice = { title: string; value: string; options: Option[]; choose: (value: string) => void }

/** The days a list covers. Without them it covers the month being shown. */
type Dates = { from?: string; to?: string }

/** A bill to pay. One that is refilled when needed has no date. */
export type ToPay = Partial<BillItem> & { b: Bill }

/** Every sheet in the app, with what it needs to open. */
export type SheetOptions = {
  addBill: {
    fromEntry?: boolean
    /** Starts from an entry that is already saved. */
    row?: Row
    /** Starts from details written by the assistant, and hands them back instead of saving. */
    draft?: Bill
    onReview?: (bill: Bill) => void
  }
  /** Everything the assistant shows apart from its chat. */
  assist: AssistantView
  backup: object
  begin: object
  bill: { b: Bill; item?: BillItem | null }
  breakdown: Dates & { cat: string; level?: number | '' }
  budget: { limit?: number }
  budgetDetail: object
  cash: Dates
  categories: object
  category: { id?: string }
  /** What an entry was for: one of your categories, or a new one. */
  chooseCategory: {
    /** `note` are typed words that say more than the category does. */
    choose: (category: Category, note?: string) => void
  }
  choice: ListChoice
  /** Asks for the password again. `done` hears whether it was right. */
  confirm: { done: (sure: boolean) => void }
  confirmEmail: object
  custom: object
  date: DateChoice
  dayList: Dates
  debt: object
  /** Where somebody is signed in. */
  devices: object
  editBill: { b: Bill; item?: BillItem | null }
  /** A report as a file. */
  export: object
  filters: object
  entry: { id?: string; copy?: boolean; type?: string; date?: string; cat?: string; loan?: string }
  /** What the super admin did with one person, with everyone, or with one's own account. */
  history: { id?: string; mine?: boolean }
  invite: object
  leave: object
  list: Dates & { title: string; type?: string; addType?: string; fixed?: boolean }
  loan: { id: string }
  /** `off` goes straight to switching it off. */
  lock: { off?: boolean }
  me: object
  /** Without `choose` it changes the month the whole app shows. */
  month: { title?: string; value?: string; choose?: (month: string) => void }
  /** Another email address that the super admin entered. */
  newAddress: object
  opening: object
  password: object
  payment: { b: Bill; item: ToPay; onPaid?: () => void }
  person: { id: string }
  personDetails: { id: string }
  personPassword: { id: string }
  /** What one person can use, and how often. */
  personRules: { id: string }
  priority: Dates & { level: number }
  privacy: object
  /** Codes on paper, for the super admin. */
  recoveryCodes: object
  reminder: object
  /** One mistake in somebody's app, and the list of all of them. */
  report: { id: string }
  reports: object
  removePerson: { id: string }
  resume: { b: Bill }
  reveal: { next: AnySheet }
  /** `preview` shows what the question looks like, whether or not it is time for it. */
  review: { date: string; preview?: boolean }
  salary: object
  search: object
  setup: object
  /** An account of its own for the money of the super admin. */
  separate: object
  signOut: object
  /** Suspends or locks the account of one person. */
  stopPerson: { id: string }
  time: TimeChoice
}
export type SheetKind = keyof SheetOptions
export type AnySheet = { [K in SheetKind]: { kind: K } & SheetOptions[K] }[SheetKind]
export type SheetOf<K extends SheetKind> = { kind: K } & SheetOptions[K]
/** `leaving` keeps a closed sheet on screen until its exit has played. */
export type OpenSheet = { id: number; sheet: AnySheet; leaving: boolean }

/** Options are only required for sheets that cannot open without them. */
export type OpenSheetFn = <K extends SheetKind>(
  kind: K,
  ...options: object extends SheetOptions[K] ? [options?: SheetOptions[K]] : [options: SheetOptions[K]]
) => void

type SheetActions = ReturnType<typeof sheetActions>
export type SheetStack = SheetActions & { sheets: OpenSheet[] }
export const SheetsContext = createContext<Pick<SheetStack, 'sheets' | 'remove'>>({ sheets: [], remove: () => {} })
export const useSheets = () => use(SheetsContext)

/** Two quick taps ask for the same sheet with the same details. Functions and elements are made anew each time. */
function isSame(one: AnySheet, other: AnySheet) {
  const [a, b] = [one, other] as Record<string, unknown>[]
  const keys = new Set([...Object.keys(a), ...Object.keys(b)])
  const remade = (value: unknown) => typeof value === 'function' || isValidElement(value)
  return [...keys].every((key) => a[key] === b[key] || (remade(a[key]) && remade(b[key])))
}

let lastId = 0

function sheetActions(setSheets: Dispatch<SetStateAction<OpenSheet[]>>) {
  /** Closing a sheet only marks it, so it can slide away first. */
  const leave = (times: number) => {
    Keyboard.dismiss()
    setSheets((list) => {
      const going = new Set(list.filter((item) => !item.leaving).slice(-times))
      return going.size ? list.map((item) => (going.has(item) ? { ...item, leaving: true } : item)) : list
    })
  }
  return {
    /** `instead` is the number of sheets on top that this one takes the place of. */
    push(sheet: AnySheet, instead = 0) {
      const id = ++lastId
      // A keyboard that was up for a field below would lie over the new sheet.
      Keyboard.dismiss()
      showSheet(sheet.kind)
      setSheets((list) => {
        const top = list.findLast((item) => !item.leaving)
        if (!instead && top && isSame(top.sheet, sheet)) return list
        return [...(instead ? list.slice(0, -instead) : list), { id, sheet, leaving: false }]
      })
    },
    pop: (times = 1) => leave(times),
    popAll: () => leave(Infinity),
    remove: (id: number) => setSheets((list) => list.filter((item) => item.id !== id)),
    /** Takes them all away at once, without their exits. */
    clear: () => setSheets((list) => (list.length ? [] : list)),
  }
}

/** The open sheets, oldest first. The actions never change, so opening a sheet leaves the pages behind it alone. */
export function useSheetStack(): SheetStack {
  const [sheets, setSheets] = useState<OpenSheet[]>([])
  const [actions] = useState(() => sheetActions(setSheets))
  return { sheets, ...actions }
}
