import { router, type Href } from 'expo-router'
import type { View } from '@/state/app'
import { showPage } from './shown'

const paths: Record<View, Href> = {
  Home: '/',
  Activity: '/activity',
  Plan: '/plan',
  Reports: '/reports',
  Bills: '/plan/bills',
  Profile: '/profile',
  People: '/people',
  Overview: '/control',
  Controls: '/control/controls',
  Health: '/control/health',
  You: '/control/you',
}

let last = { step: '', at: 0 }

/** Takes each step once. A second quick tap asks for the same step while the first is still under way. */
function once(step: string, go: () => void) {
  const now = Date.now()
  // Without the sign, so a clock that is set back cannot block anything.
  if (step === last.step && Math.abs(now - last.at) < 600) return
  last = { step, at: now }
  go()
}

/** Between the tabs of the super admin page. */
export function goToControl(view: View) {
  const own = view === 'Controls' || view === 'Health' || view === 'You'
  once(view, () => {
    showPage(view)
    router.navigate(view === 'People' ? '/control/people' : own ? paths[view] : '/control')
  })
}

/** Profile and People open over the tabs, and Bills over Plan. Everything else is a tab. */
export function goTo(view: View) {
  const over = view === 'Profile' || view === 'People' || view === 'Bills'
  const href = paths[view]
  once(view, () => {
    showPage(view)
    // `navigate` never opens a screen on top of itself, however late the second tap arrives.
    if (over) router.navigate(href, { withAnchor: true })
    else router.dismissTo(href, { withAnchor: true })
  })
}

/** Opens the chat. What it is about never becomes a part of the address. */
export function goAsk() {
  once('ask', () => {
    showPage('ask')
    router.navigate('/ask')
  })
}

/** Leaves `from` for the screen before it, or for `view` when the app was opened straight on this screen. */
export function goBack(from: string, view: View) {
  once('leave ' + from, () => {
    if (router.canGoBack()) router.back()
    else router.replace(paths[view])
  })
}
