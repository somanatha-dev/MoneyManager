import { createContext, use } from 'react'
import { useApp } from '@/state/app'
import type { Row } from '@/types'
import type { ChatContext, PreviewLedger, PreviewSheet } from './types'
import type { Chats } from './useChats'

export type Options = { assistance: boolean; categoryHints: boolean; insights: boolean; recurring: boolean }

/** What the assistant's own screens and sheets share. */
export type PreviewState = {
  active: boolean
  chats: Chats
  options: Options
  changeOptions: (change: Partial<Options>) => void
  /** Categories remembered for a word, such as `gym`. */
  rules: Record<string, string>
  setRules: (rules: Record<string, string>) => void
  dismissed: string[]
  dismiss: (ids: string[]) => void
  scenario: string
  reset: (scenario: string) => void
  panel: (sheet: PreviewSheet) => void
  /** Opens the chat with a question, or with the entries behind what is on screen. */
  ask: (question?: string, context?: ChatContext | null) => void
  askAbout: (title: string, rows: Row[], from: string, to: string) => void
  exit: () => void
  /** Height of the clock and the band above every screen. */
  top: number
}
export const PreviewContext = createContext<PreviewState | null>(null)

export function usePreview() {
  const app = useApp()
  const preview = use(PreviewContext)
  if (!preview) throw new Error('usePreview needs the assistant preview around it.')
  return { ...app, ...preview, db: app.db as PreviewLedger }
}
