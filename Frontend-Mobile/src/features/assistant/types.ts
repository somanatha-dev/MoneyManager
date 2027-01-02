import type { ReactNode } from 'react'
import type { BillDraft, EntryDraft, SetupDraft } from '@/domain/describe.js'
import type { EvidenceFilter, Parts } from '@/domain/evidence.js'
import type { Repeat } from '@/domain/repeats.js'
import type { Left, SwitchedOff } from '@/domain/rules.js'

/** What a chat is about: where to look, and never what was found there. */
export type Scope = EvidenceFilter & {
  topic?: string
  unit?: string
  period?: string
  name?: string
  label?: string
  point?: string
}

export type ProposalKind = 'entries' | 'bills' | 'goal' | 'budget' | 'setup' | 'hint'
export type ProposalState = 'open' | 'done' | 'cancelled' | 'expired'
type Drafts = {
  entries: { rows: (EntryDraft & { id?: string })[] }
  bills: { bills: BillDraft[] }
  goal: { name: string; target: number | null; monthly: number | null; saved?: number }
  budget: { budget?: number | null; fixed?: number }
  setup: Partial<SetupDraft>
  hint: { words: string; cat: string }
}
/** A change to check before it is saved. One that the server prepared in a chat has an id. */
export type ProposalOf<K extends ProposalKind> = { kind: K; draft: Drafts[K]; id?: string; state?: ProposalState }
export type Proposal = { [K in ProposalKind]: ProposalOf<K> }[ProposalKind]

/** `shown` stands for a value that is no amount, such as a share. `how` is the sum it came from. */
type Metric = {
  name: string
  value: number | null
  filter?: EvidenceFilter
  note?: string
  shown?: string
  how?: Parts
}
/** Something AI noticed in a report. */
export type InsightData = { kind: 'good' | 'watch' | 'idea'; text: Parts; possible: boolean; figures: Metric[] }

/** An answer from the server. Each figure says which entries it was worked out from. */
export type AnswerData = {
  text: Parts
  /** Who wrote it, if it was not the app itself. */
  by?: 'ai'
  metrics?: Metric[]
  groups?: { title: string; list: { name: string; diff: number; now: EvidenceFilter; then: EvidenceFilter }[] }
  bars?: { title: string; list: { name: string; value: number; filter?: EvidenceFilter }[] }
  rows?: { filter: EvidenceFilter; count: number; total: number }
  bills?: { key: string; name: string; due: string; amount: number | null; estimate: boolean }[]
  proposal?: Proposal
  options?: string[]
  action?: { label: string; to: { page?: string; open?: string; with?: Record<string, unknown> } }
  follow?: string[]
  source?: Parts
  points?: { text: Parts; possible: boolean }[]
  explain?: 'wait' | 'done' | 'none'
  notice?: string
  /** The question asked for something the assistant does not do. */
  refused?: boolean
}

/** A question to the server, and its answer. */
export type TurnMessage = {
  id?: string
  key: string
  input: string
  turn?: string
  before: Scope
  status: 'checking' | 'done' | 'stopped' | 'error'
  answer: AnswerData | null
  useful?: boolean | null
  problem?: string
  /** AI was asked for by name. */
  ai?: boolean
  /** The answer may already be there, so the same key is used again. */
  reuse?: boolean
  revision?: number
  at?: string
}
export type Thread = {
  id: string
  conversation: string | null
  title: string
  draft: string
  messages: TurnMessage[]
  scope: Scope
  question: string
  more: boolean
  loading: boolean
  problem: string
}
export type ChatSummary = { id: string; title: string; turns: number }

export type AssistantSettings = {
  on: boolean
  /** Whether AI may read questions, which sends them to Groq. */
  cloud: boolean
  automatic: boolean
  history: boolean
  suggest: boolean
  observe: boolean
  repeats: boolean
}
/** Whether AI answers: it does, the person can switch it on, the server cannot use it, or the super admin switched it off. */
export type AIState = 'on' | 'offer' | 'missing' | 'switched'
export type AssistantInfo = {
  settings: AssistantSettings
  /** `hint` says what the super admin still has to do. The server sends it to nobody else. */
  cloud: { ready: boolean; reason?: string; hint?: string } & SwitchedOff
  /** How often AI can still help today. An older server does not say it. */
  left?: { answers: Left; help: Left }
  dismissed: string[]
}

/** What the chat page says and does. */
export type ChatView = {
  Answer: (props: {
    message: TurnMessage
    last: boolean
    submit: (text?: string, retry?: TurnMessage) => void
  }) => ReactNode
  placeholder: string
  /** Beside the title, such as whether AI is on. */
  status?: ReactNode
  longest: number
  noted: string
  intro: { title: string; lede: string; first: string[]; more?: string[]; foot?: ReactNode }
  /** What the chat is about. Each can be taken away. */
  chips: { label: string; remove: () => void }[]
  /** Above the first question, such as a way to earlier ones. */
  above?: ReactNode
  send: (text: string, retry?: TurnMessage) => void
  /** Whether AI could answer this as well, and how to ask it. */
  deeper?: (message: TurnMessage) => boolean
  askAI?: (message: TurnMessage) => void
  /** The name of the button that asks again, or nothing when there is no reason to. */
  again: (message: TurnMessage) => string | false
  waiting: (message: TurnMessage) => string
  copy: (message: TurnMessage) => string
  rate?: (message: TurnMessage, useful: boolean) => void
}

/** Every sheet of the connected assistant. */
export type AssistantView =
  | { view: 'settings' | 'history' | 'entries' | 'bills' | 'setup' | 'purchase' }
  | {
      view: 'rows'
      title: string
      filter: EvidenceFilter
      /** What the entries were compared with. */
      then?: EvidenceFilter
      /** What the answer was worked out from, to notice that entries changed. */
      expected?: { count: number; total: number }
      about?: Parts
      question?: string
      repeat?: Repeat
    }
  | { view: 'ahead'; about: Parts; question?: string }
  | { view: 'goal'; id: string }
  | { view: 'proposal'; proposal: Proposal }
