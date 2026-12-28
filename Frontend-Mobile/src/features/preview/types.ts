import type { Bill, BillItem, LedgerData, Row } from '@/types'

export type Goal = { id: string; title: string; target: number; payment: number; saved: number }
export type SetupKey = 'salary' | 'rent' | 'food' | 'wifi' | 'saving'

/** The sample ledger, with the plans that only the assistant makes. None of it is ever stored. */
export type PreviewLedger = LedgerData & {
  goals?: Goal[]
  /** Answers whose proposal was accepted. */
  confirmed?: string[]
  setup?: Partial<Record<SetupKey, number | null>>
  scenario?: { price: number; saving: number }
}

export type DraftEntry = {
  key: string
  type: 'expense' | 'salary' | 'income'
  note: string
  raw: string
  date: string
  cat: string
  level: string
  /** Whether it pays the bill it matches. Null until that is decided. */
  link: boolean | null
  existingId?: string | null
  createNew?: boolean
}
export type DraftBill = Bill & { replace?: string }

export type ProposalKind = 'entries' | 'bills' | 'goal' | 'budget' | 'setup' | 'purchase'
export type Proposal = {
  kind: ProposalKind
  input?: string
  sample?: string
  title?: string
  target?: string
  payment?: string
  amount?: string
  saving?: string
  rows?: DraftBill[]
}

type Metric = { name: string; value: number; rows?: Row[] }
export type Change = { name: string; now: Row[]; then: Row[]; diff: number }
export type Topic = { last?: boolean; dining?: boolean; food?: boolean; above?: number }
export type Reply = {
  text: string
  error?: boolean
  metrics?: Metric[]
  groups?: Change[]
  bills?: BillItem[]
  source?: string
  action?: 'addBill'
  proposal?: Proposal
  follow?: string[]
  topic?: Topic
}

/** What was on screen when the question was asked. */
export type ChatContext = {
  title: string
  ids: string[]
  from: string
  to: string
  previousIds?: string[]
  bills?: BillItem[]
  observation?: string
  pace?: boolean
}

export type Finding = { id: string; text: string; rows?: Row[]; prior?: Row[]; bills?: BillItem[] }

/** Every sheet that only the preview opens. */
export type PreviewSheet =
  | { view: 'settings' | 'history' | 'stale' | 'entries' | 'bills' | 'setup' }
  | { view: 'review'; to: string }
  | {
      view: 'rows'
      title: string
      rows?: Row[]
      prior?: Row[]
      bills?: BillItem[]
      id?: string
      text?: string
      observation?: boolean
    }
  | { view: 'proposal'; proposal: Proposal; id: string }
