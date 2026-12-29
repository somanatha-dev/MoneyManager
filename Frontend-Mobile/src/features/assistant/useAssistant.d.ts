import type { BillDraft, EntryDraft } from '@/domain/describe.js'
import type { AssistantInfo, AssistantSettings, ChatSummary, InsightData, Scope, Thread, TurnMessage } from './types'

type Options = { signal?: AbortSignal; timeout?: number; params?: Record<string, string> }
type Reply = Promise<{ data: any }>
/** How the assistant reaches the server. A problem is thrown as an error with `status` and `code`. */
export type Http = {
  get: (path: string, options?: Options) => Reply
  post: (path: string, body: object, options?: Options) => Reply
  patch: (path: string, body: object, options?: Options) => Reply
  put: (path: string, body: object, options?: Options) => Reply
  delete: (path: string, options?: Options) => Reply
}
export type Assistant = {
  /** Null until the server has answered. */
  info: AssistantInfo | null
  on: boolean
  /** Switched on, with a ledger, and nothing covered. */
  active: boolean
  thread: Thread
  chats: ChatSummary[] | null
  busy: boolean
  /** `ai` asks AI even though the app has an answer of its own. */
  send: (text: string, again?: TurnMessage | null, before?: Scope, ai?: boolean) => Promise<void>
  stop: () => void
  create: (question?: string, scope?: Scope) => void
  select: (conversation: string) => Promise<void>
  earlier: () => Promise<void>
  list: () => Promise<boolean>
  find: (text: string) => Promise<ChatSummary[]>
  rename: (id: string, title: string) => Promise<boolean>
  remove: (id: string) => Promise<boolean>
  clear: () => Promise<boolean>
  reset: () => void
  rate: (message: TurnMessage, useful: boolean) => Promise<boolean>
  mark: (proposal: string, state: 'open' | 'done' | 'cancelled') => void
  refuse: (proposal: string) => Promise<boolean>
  load: () => Promise<boolean>
  set: (change: Partial<AssistantSettings>) => Promise<boolean>
  dismiss: (key: string, back?: boolean) => Promise<void>
  patch: (change: Partial<Thread>) => void
  category: (
    text: string,
    options?: { automatic?: boolean; signal?: AbortSignal }
  ) => Promise<{ cat?: string | null; problem?: string }>
  icon: (
    name: string,
    options?: { automatic?: boolean; signal?: AbortSignal }
  ) => Promise<{ icon?: string | null; problem?: string }>
  /** Without `ask` the server decides whether it is time to look again. `revision` is what they are about. */
  insights: (
    period: { from: string; to: string },
    options?: { ask?: boolean; signal?: AbortSignal }
  ) => Promise<{ items?: InsightData[] | null; revision?: number; problem?: string }>
  read: (
    text: string,
    kind: string,
    signal?: AbortSignal
  ) => Promise<{ items?: (EntryDraft | BillDraft)[]; problem?: string }>
}
export function useAssistant(options: {
  http?: Http | null
  who?: string
  ready: boolean
  online?: boolean
  closed: boolean
  report: (problem: string) => void
}): Assistant
