import { createContext, use } from 'react'
import type { OpenSheetFn } from '@/state/sheets'
import type { Assistant } from './useAssistant.js'
import type { AssistantSettings, AssistantView, TurnMessage } from './types'
import { aiState } from './words.js'

type Connected = {
  chats: Assistant
  open: OpenSheetFn
  /** How many changes the server has saved, and how many are still on this phone. */
  revision: number
  unsent: number
}
/** The assistant of whoever is signed in. It is apart from the rest of the app, because it changes with every key. */
export const ConnectedContext = createContext<Connected | null>(null)

const off: Partial<AssistantSettings> = {}

export function useConnected() {
  const connected = use(ConnectedContext)
  if (!connected) throw new Error('The assistant needs an account around it.')
  const { chats, open, revision, unsent } = connected
  const { info, active } = chats
  const settings = info?.settings || off
  const changedSince = (then?: number) => then != null && (then < revision || unsent > 0)
  /** Whether entries changed since figures were worked out. A prepared change is checked again in its form. */
  function isOld({ answer, revision: then }: TurnMessage) {
    const { metrics, groups, bars, rows, bills, proposal } = answer || {}
    const figures = !proposal && (metrics || groups || bars || rows || bills)
    return !!figures && changedSince(then)
  }
  const state = aiState(info)
  return {
    ...{ chats, info, settings, active, isOld, changedSince, revision, state },
    /** Whether AI may be asked, and can answer. */
    cloud: state === 'on',
    panel: (view: AssistantView) => open('assist', view),
  }
}
