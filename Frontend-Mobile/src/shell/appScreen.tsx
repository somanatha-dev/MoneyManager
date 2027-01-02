import { useIsFocused } from 'expo-router'
import { startTransition, useDeferredValue, useEffect, useState, type ComponentType } from 'react'
import { bench, drawn } from '@/lib/probe'
import { isCovered } from '@/lib/covered'
import { whenQuiet } from '@/lib/quiet'
import { several } from '@/state/account'
import { AppContext, useApp } from '@/state/app'
import { ThemeProvider } from '@/theme/ThemeProvider'

/** Which tab is drawn when, or `first` for the page on which everybody begins. */
type Turn = 'first' | 'opened' | 1 | 2 | 3
type DrawnProps = { who: string; screen: ComponentType; turn: Turn }

function Drawn({ who, screen: Screen, turn }: DrawnProps) {
  const app = useApp()
  const focused = useIsFocused()
  // While one account takes the place of another, only the page that will be seen counts. The one before is still leaving.
  const [ready, setReady] = useState(() => turn === 'first' || (!isCovered() && (focused || turn === 'opened')))
  const later = useDeferredValue(app)
  const shown = focused ? app : later
  useEffect(() => {
    if (ready) return
    let stop = () => {}
    const draw = () => startTransition(() => setReady(true))
    const wait = focused ? 0 : 500 + (typeof turn === 'number' ? turn : 0) * 450
    const timer = setTimeout(() => (focused ? draw() : (stop = whenQuiet(draw))), wait)
    return () => {
      clearTimeout(timer)
      stop()
    }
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
export function appScreen(Screen: ComponentType, turn: Turn = 'opened') {
  return function AppScreen() {
    const { accounts } = useApp()
    const who = accounts.me.id
    // Without anybody, something else covers everything, so there is nothing to draw.
    return who ? <Drawn key={who} who={who} screen={Screen} turn={turn} /> : null
  }
}
