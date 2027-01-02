import { useIsFocused } from 'expo-router'
import { startTransition, useDeferredValue, useEffect, useState, type ComponentType } from 'react'
import { bench, drawn } from '@/lib/probe'
import { AppContext, useApp } from '@/state/app'
import { ThemeProvider } from '@/theme/ThemeProvider'

/**
 * Wraps every page. It keeps the page you are on quick:
 * - A page starts over when someone else signs in.
 * - A page that is out of sight takes in changes later, when the phone has nothing better to do.
 * - A tab with a `turn` is drawn ahead of time, one after the other, once the first page is up. If it is
 *   opened before that, the bar answers first and the page follows.
 */
export function appScreen(Screen: ComponentType, turn = 0) {
  return function AppScreen() {
    const app = useApp()
    const focused = useIsFocused()
    const [ready, setReady] = useState(focused || !turn)
    const later = useDeferredValue(app)
    const shown = focused ? app : later
    useEffect(() => {
      if (ready) return
      const timer = setTimeout(() => startTransition(() => setReady(true)), focused ? 0 : 500 + turn * 450)
      return () => clearTimeout(timer)
    }, [ready, focused])
    const name = Screen.name
    useEffect(() => {
      if (focused && ready) drawn(name)
    }, [focused, ready, name, shown.accounts.me.id])
    useEffect(() => {
      if (focused) bench(shown.db, shown.today, shown.accounts.me.id)
    }, [focused, shown])
    if (!ready) return null
    return (
      <AppContext value={shown}>
        <ThemeProvider scheme={shown.scheme} control={shown.control}>
          <Screen key={shown.accounts.me.id} />
        </ThemeProvider>
      </AppContext>
    )
  }
}
