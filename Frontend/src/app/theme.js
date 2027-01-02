// Browser chrome follows the page canvas. index.html applies the first two before first paint.
const canvas = { light: '#e9eff6', dark: '#0d0b10' }
const slate = { light: '#e7eaef', dark: '#10141a' }
let running = null

/** `side` is "control" for the super admin page, see styles/themes/control.css. */
export function applyTheme(theme, side) {
  const { dataset } = document.documentElement
  dataset.theme = theme
  if (side) dataset.side = side
  else delete dataset.side
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', (side ? slate : canvas)[theme])
}

// The new theme opens as a circle from the pressed control. The page is updated in place, so
// nothing remounts, moves or loses focus.
export function revealTheme(update) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  if (still || !document.startViewTransition) return update()
  const root = document.documentElement
  const pressed = document.activeElement?.closest('button')?.getBoundingClientRect()
  root.style.setProperty('--reveal-x', pressed ? pressed.x + pressed.width / 2 + 'px' : '50%')
  root.style.setProperty('--reveal-y', pressed ? pressed.y + pressed.height / 2 + 'px' : '0px')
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

// The transition holds a picture of the old screen. Drop it before amounts are masked.
export function endReveal() {
  running?.skipTransition()
}
