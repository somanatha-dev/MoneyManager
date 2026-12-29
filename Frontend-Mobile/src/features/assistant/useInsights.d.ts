import type { AssistantSettings, InsightData } from './types'
import type { Assistant } from './useAssistant.js'

type Connected = {
  chats: Assistant
  settings: Partial<AssistantSettings>
  revision: number
  changedSince: (then?: number) => boolean
}
export function useInsights(
  assist: Connected,
  period: { from: string; to: string },
  watching: boolean
): {
  items: InsightData[] | null
  waiting: boolean
  problem: string
  /** Entries changed since they were written. */
  old: boolean
  again: () => void
}
