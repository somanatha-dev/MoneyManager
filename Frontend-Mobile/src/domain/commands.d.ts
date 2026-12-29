import type { Bill, BillChange, BillItem, Category, Goal, Hint, LedgerData, Plan, Rate, Row } from '@/types'
import type { NewBill, NewEntry } from './describe.js'

/** A change as a request to the server: path, details and method. */
export type Command = [path: string, details: object | null, method?: 'post' | 'patch' | 'put' | 'delete']

export function entryCommand(
  row: Row,
  options?: { edit?: boolean; category?: Category | null; allowDuplicate?: boolean }
): Command
export const deleteEntryCommand: (id: string) => Command
export const addCategoryCommand: (category: Category) => Command
export const editCategoryCommand: (id: string, change: Partial<Category>) => Command
export const addBillCommand: (bill: Bill) => Command
export const reviseBillCommand: (bill: Bill, next: Bill, cutoff?: string) => Command
export const billCommand: (
  bill: Bill,
  action: 'pause' | 'resume' | 'end' | 'payments',
  fields?: Record<string, unknown>
) => Command
export const occurrenceCommand: (item: BillItem, change: BillChange) => Command
export const addEntriesCommand: (entries: NewEntry[]) => Command
export const addBillsCommand: (bills: NewBill[]) => Command
export const addGoalCommand: (goal: Goal) => Command
/** `add` puts something aside for this month. */
export const editGoalCommand: (id: string, change: Partial<Goal> & { add?: number }) => Command
export const deleteGoalCommand: (id: string) => Command
export const rememberCommand: (hint: Hint) => Command
export const forgetCommand: (id: string) => Command
export const reviewCommand: (date: string) => Command
export const reminderCommand: (settings: Pick<LedgerData, 'reminder' | 'enabled'>) => Command
export const planCommand: (fields: {
  opening?: Pick<LedgerData, 'start' | 'opening' | 'included'>
  rate?: Rate
  plan?: Plan
}) => Command
export const startCommand: (ledger: LedgerData) => Command
