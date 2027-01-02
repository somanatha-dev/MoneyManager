// The accounts that somebody has signed in to with this browser. Each has a cookie of its own, which no script can read.
// What is kept here is only enough for the circles and for signing in again, and signing out takes it away. A tab shows one
// account. Going to another opens the page again, so nothing of the one before is left in it.
import { useSyncExternalStore } from 'react'
import { colourOf, isList, letterOf, mostAccounts, withAccount, withoutAccount } from '../domain/several.js'
import { isSuper } from '../domain/people.js'

// index.html and the sign-in pages use the same names.
const names = { list: 'moneymanager:accounts', open: 'moneymanager:open', going: 'moneymanager:going' }

function read() {
  try {
    const value = JSON.parse(localStorage.getItem(names.list))
    return isList(value) ? value : []
  } catch {
    return []
  }
}
let list = read()
const listeners = new Set()
function keep(next) {
  list = next
  try {
    localStorage.setItem(names.list, JSON.stringify(list))
  } catch {
    // Then it is only known for as long as this tab is open.
  }
  for (const listener of listeners) listener()
}
// Another tab has added one, or signed out of one.
window.addEventListener('storage', (event) => {
  if (event.key !== names.list) return
  list = read()
  for (const listener of listeners) listener()
})
const subscribe = (listener) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** This tab shows `me` now. Their name may have changed since the last time. */
export function remember(me) {
  sessionStorage.setItem(names.open, me.id)
  const now = list.find(({ id }) => id === me.id)
  if (!now || now.out || ['name', 'email', 'role'].some((key) => now[key] !== me[key])) keep(withAccount(list, me))
}
export function forget(id) {
  sessionStorage.removeItem(names.open)
  keep(withoutAccount(list, id))
}
export const others = (id) => list.filter((item) => item.id !== id)
export const addressOf = (id) => list.find((item) => item.id === id)?.email ?? ''
export const openHere = () => sessionStorage.getItem(names.open)

/**
 * How long opening an account takes, in milliseconds, so that it can be seen what happens. The circle moves to the middle,
 * the page is opened again below it, and after `least` the account shows. The phone app does the same.
 */
const moves = { glide: 540, least: 1000, leave: 340 }
const isCalm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** The circle of the account that is next covers the change, here and in index.html until the new page is drawn. */
export function goTo(id, from) {
  const item = list.find((other) => other.id === id)
  if (!item) return
  const look = getComputedStyle(document.documentElement)
  const colours = { '--colour': colourOf(item) }
  for (const name of ['--hero', '--hero-ink', '--hero-solid']) colours[name] = look.getPropertyValue(name)
  const circle = { name: item.name, letter: letterOf(item), boss: isSuper(item), colours, at: Date.now() }
  sessionStorage.setItem(names.open, id)
  sessionStorage.setItem(names.going, JSON.stringify(circle))
  const open = () => location.replace('/')
  const cover = window.showCircle(circle)
  if (isCalm() || !from) return open()
  const ball = cover.querySelector('.circle')
  const [at, to] = [from.getBoundingClientRect(), ball.getBoundingClientRect()]
  const x = at.x + at.width / 2 - to.x - to.width / 2
  const y = at.y + at.height / 2 - to.y - to.height / 2
  // Without rays, as in Profile, all of it is the ball.
  const bare = !from.classList.contains('dialled')
  const size = at.width / to.width / (bare ? 0.74 : 1)
  // It is on its way, and not here any more.
  from.style.visibility = 'hidden'
  const way = { duration: moves.glide, easing: 'cubic-bezier(0.45, 0, 0.1, 1)' }
  if (bare) {
    ball.animate({ opacity: [0, 1] }, { ...way, pseudoElement: '::before' })
    ball.animate({ opacity: [0, 0.5] }, { ...way, pseudoElement: '::after' })
  }
  const move = ball.animate({ transform: [`translate(${x}px, ${y}px) scale(${size})`, 'none'] }, way)
  move.finished.then(open, open)
}
/** The new page is there. Its circle comes closer and fades, and light spreads from it. */
export function arrived() {
  const cover = document.getElementById('going')
  if (!cover || cover.hidden) return
  const calm = isCalm()
  const rest = calm ? 0 : Number(cover.dataset.at) + moves.least - Date.now()
  const end = () => cover.remove()
  setTimeout(
    () => {
      const time = { duration: moves.leave, fill: 'forwards' }
      const [light, ball, name] = ['s', '.circle', 'b'].map((part) => cover.querySelector(part))
      if (!calm) {
        light.animate({ transform: ['none', 'scale(2.4)'], opacity: [0.6, 0] }, { ...time, easing: 'ease-out' })
        name.animate({ opacity: [1, 0, 0] }, time)
        ball.animate({ transform: ['none', 'scale(1.9)'], opacity: [1, 0, 0] }, { ...time, easing: 'ease-in-out' })
      }
      const gone = cover.animate({ opacity: [1, 0] }, { ...time, easing: 'ease-in-out' })
      gone.finished.then(end, end)
    },
    Math.min(moves.least, Math.max(0, rest))
  )
}
/** To the page for signing in to one more. */
export const addOne = () => location.assign('/account/login?add')
/** To the circles. */
export function choose() {
  sessionStorage.removeItem(names.open)
  location.replace('/')
}

export const useSeveral = () => useSyncExternalStore(subscribe, () => list)
export const isFull = () => list.length >= mostAccounts
