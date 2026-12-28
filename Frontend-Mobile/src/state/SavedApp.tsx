import { useSegments } from 'expo-router'
import { useSyncExternalStore, type ReactNode } from 'react'
import { goAsk } from '@/lib/navigate'
import { Opening } from '@/features/profile/Opening'
import { Shell } from '@/shell/Shell'
import { account } from './account'
import { useSheetStack } from './sheets'
import { useSavedLedger } from './useSavedLedger'
import { useToast } from './useToast'

/** The app with the figures of whoever is signed in, or with the sample data. */
export function SavedApp({ children }: { children: ReactNode }) {
  const stack = useSheetStack()
  const [toast, setToast] = useToast(stack.sheets.length > 0)
  const previewing = (useSegments()[0] as string) === 'preview'
  const { clear } = stack
  const ask = (question?: string) => {
    clear()
    goAsk(question)
  }
  const app = useSavedLedger(stack, setToast, { paused: previewing, ask })
  // Signed in for the first time on this phone, and the ledger is still on its way.
  const { me, loaded, offline } = useSyncExternalStore(account.subscribe, account.get)
  const waits = app.workspace === 'account' && !!me && !loaded
  return (
    <Shell
      app={app}
      stack={stack}
      toast={toast}
      cover={waits && <Opening offline={offline} retry={() => void account.sync(true)} />}
    >
      {children}
    </Shell>
  )
}
