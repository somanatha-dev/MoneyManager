import { useSegments } from 'expo-router'
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { ConnectedContext } from '@/features/assistant/connected'
import { useAssist } from '@/features/assistant/useAssist'
import { useAssistant } from '@/features/assistant/useAssistant.js'
import { Opening } from '@/features/profile/Opening'
import { goAsk } from '@/lib/navigate'
import { showPage, showSheet } from '@/lib/shown'
import { Shell } from '@/shell/Shell'
import { UpdateNeeded } from '@/shell/UpdateNeeded'
import { account, assistantHttp } from './account'
import type { AppState } from './app'
import { useLockWatch } from './lock'
import { useRelease, useReleaseCheck } from './release'
import { useSheetStack } from './sheets'
import { useSavedLedger } from './useSavedLedger'
import { useSeveralWatch } from './useSeveral'
import { useToast } from './useToast'

/** The app with the figures of whoever is signed in. */
export function SavedApp({ children }: { children: ReactNode }) {
  const stack = useSheetStack()
  const [toast, setToast] = useToast(stack.sheets.length > 0)
  const [error, setError] = useState('')
  const online = useSyncExternalStore(account.subscribe, account.get)
  useLockWatch(online.me?.id ?? '')
  useSeveralWatch(stack.sheets.length > 0)
  useReleaseCheck()
  const { needed } = useRelease()
  // Whatever waits here is sent first, and nobody loses what they are typing in a sheet. After that it stays closed.
  const [closed, setClosed] = useState(false)
  const isReady = !stack.sheets.length && !online.waiting.length
  if (closed ? !needed : needed && isReady) setClosed(!closed)
  // The nightly review never opens over a chat.
  const segments = useSegments() as string[]
  const paused = segments[0] === 'ask'
  // Also after going back, or after a tab at the bottom.
  const route = segments.at(-1)
  useEffect(() => showPage(route?.startsWith('(') ? 'index' : route), [route])
  const top = stack.sheets.findLast((item) => !item.leaving)?.sheet.kind
  useEffect(() => showSheet(top), [top])
  const ledger = useSavedLedger(stack, setToast, { online, error, setError, paused })
  const { loaded, offline } = online
  // Someone who still has to choose a password is not in yet.
  const me = ledger.accounts.signedOut ? null : online.me
  const chats = useAssistant({
    http: me ? assistantHttp : null,
    who: me ? me.id : '',
    ready: loaded && !!online.db,
    online: !offline,
    closed: ledger.prefs.hidden,
    report: setError,
  })
  // The chat changes with every key. Everything else only has to know how to open it.
  const latest = useRef(chats)
  useEffect(() => {
    latest.current = chats
  })
  const { clear } = stack
  const { open, db } = ledger
  const ask: AppState['ask'] = (question = '', scope) => {
    if (question || scope) latest.current.create(question, scope)
    clear()
    goAsk()
  }
  const { info, active } = chats
  const assist = useAssist({ connected: !!me, info, active, db, open, ask })
  const restore: AppState['restore'] = async (next, message) => {
    await ledger.restore(next, message)
    // The chat that is open was about other entries.
    latest.current.reset()
  }
  const app: AppState = { ...ledger, assist, ask: active ? ask : null, restore }
  const connected = {
    chats,
    open,
    revision: online.revision,
    unsent: online.waiting.length,
  }
  return (
    <ConnectedContext value={connected}>
      <Shell
        app={app}
        stack={stack}
        toast={toast}
        // Signed in for the first time on this phone, and the ledger is still on its way.
        cover={
          closed && needed ? (
            <UpdateNeeded release={needed} />
          ) : (
            me && !loaded && <Opening offline={offline} retry={() => void account.sync(true)} />
          )
        }
      >
        {children}
      </Shell>
    </ConnectedContext>
  )
}
