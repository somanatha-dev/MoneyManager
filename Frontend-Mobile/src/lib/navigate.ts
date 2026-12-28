import { router, type Href } from 'expo-router'
import type { View } from '@/state/app'

const paths: Record<View, string> = {
  Home: '/',
  Activity: '/activity',
  Plan: '/plan',
  Reports: '/reports',
  Bills: '/plan/bills',
  Profile: '/profile',
  People: '/people',
}

/** The assistant preview has the same screens under its own address, with its own figures. */
export type Base = '' | '/preview'
const hrefOf = (view: View, base: Base = '') => (base + (view === 'Home' && base ? '' : paths[view])) as Href

let last = { step: '', at: 0 }

/** Takes each step once. A second quick tap asks for the same step while the first is still under way. */
function once(step: string, go: () => void) {
  const now = Date.now()
  // Without the sign, so a clock that is set back cannot block anything.
  if (step === last.step && Math.abs(now - last.at) < 600) return
  last = { step, at: now }
  go()
}

/** Profile and People open over the tabs, and Bills over Plan. Everything else is a tab. */
export function goTo(view: View, base: Base = '') {
  const over = view === 'Profile' || view === 'People' || view === 'Bills'
  const href = hrefOf(view, base)
  once(base + view, () => {
    // `navigate` never opens a screen on top of itself, however late the second tap arrives.
    if (over) router.navigate(href, { withAnchor: true })
    else router.dismissTo(href, { withAnchor: true })
  })
}

/** Opens the assistant's own copy of the app. */
export function goPreview() {
  once('preview', () => router.navigate('/preview' as Href))
}

/** Opens the assistant, with a question if there is one. */
export function goAsk(question = '') {
  once('ask', () =>
    router.navigate(('/preview/ask' + (question && '?question=' + encodeURIComponent(question))) as Href)
  )
}

/** Leaves `from` for the screen before it, or for `view` when the app was opened straight on this screen. */
export function goBack(from: string, view: View, base: Base = '') {
  once('leave ' + from, () => {
    if (router.canGoBack()) router.back()
    else router.replace(hrefOf(view, base))
  })
}
