import { useIsFocused } from 'expo-router'
import { startTransition, useDeferredValue, useEffect, useState, type ComponentType } from 'react'
import { bench, drawn } from '@/lib/probe'
import { isCovered } from '@/lib/covered'
import { several } from '@/state/account'
import { AppContext, useApp } from '@/state/app'
import { ThemeProvider } from '@/theme/ThemeProvider'

type DrawnProps = { who: string; screen: ComponentType; turn: number }

function Drawn({ who, screen: Screen, turn }: DrawnProps) {
  const app = useApp()
  const focused = useIsFocused()
  // While one account takes the place of another, only the page that is about to be seen counts.
  const [ready, setReady] = useState(() => focused || (!turn && !isCovered()))
  const later = useDeferredValue(app)
  const shown = focused ? app : later
  useEffect(() => {
    if (ready) return
    const timer = setTimeout(() => startTransition(() => setReady(true)), focused ? 0 : 500 + turn * 450)
    return () => clearTimeout(timer)
  }, [ready, focused, turn])
  const here = ready && focused
  const name = Screen.name
  useEffect(() => {
    if (here) drawn(name)
  }, [here, name])
  useEffect(() => {
    if (focused) bench(shown.db, shown.today, shown.accounts.me.id)
  }, [focused, shown])
  useEffect(() => {
    if (!here || !isCovered()) return
    // The first frame after this one shows it. Then the circle of this account can go.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => several.drawn(who))
    })
    return () => cancelAnimationFrame(frame)
  }, [here, who])
  if (!ready) return null
  return (
    <AppContext value={shown}>
      <ThemeProvider scheme={shown.scheme} control={shown.control}>
        <Screen />
      </ThemeProvider>
    </AppContext>
  )
}

/**
 * Wraps every page. It keeps the page you are on quick:
 * - A page starts over when someone else signs in.
 * - A page that is out of sight takes in changes later, when the phone has nothing better to do.
 * - A tab with a `turn` is drawn ahead of time, one after the other, once the first page is up. If it is
 *   opened before that, the bar answers first and the page follows.
 */
export function appScreen(Screen: ComponentType, turn = 0) {
  return function AppScreen() {
    const { accounts } = useApp()
    const who = accounts.me.id
    // Without anybody, something else covers everything, so there is nothing to draw.
    return who ? <Drawn key={who} who={who} screen={Screen} turn={turn} /> : null
  }
}
