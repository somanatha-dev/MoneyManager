// Browser chrome follows the page canvas. index.html applies the same values before first paint.
const canvas = { light: '#ffffff', dark: '#030303' }
let running = null

export function applyTheme(theme) {
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', canvas[theme])
}

// Gradients cannot transition between themes, so the browser blends one picture of the page
// into the next. The DOM is updated in place: nothing remounts, moves or loses focus.
export function crossfadeTheme(update) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  if (still || !document.startViewTransition) {
    update()
    return
  }
  const root = document.documentElement
  root.dataset.recolouring = ''
  const transition = document.startViewTransition(update)
  running = transition
  transition.ready.catch(() => {})
  transition.finished.finally(() => {
    if (running !== transition) return
    running = null
    delete root.dataset.recolouring
  })
}

export function endCrossfade() {
  running?.skipTransition()
}
