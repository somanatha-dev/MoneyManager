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

/** The circle of the account that is next covers the change, here and in index.html until the new page is drawn. */
export function goTo(id, from) {
  const item = list.find((other) => other.id === id)
  if (!item) return
  const circle = { name: item.name, letter: letterOf(item), colour: colourOf(item), boss: isSuper(item) }
  sessionStorage.setItem(names.open, id)
  sessionStorage.setItem(names.going, JSON.stringify(circle))
  const open = () => location.replace('/')
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  const cover = window.showCircle(circle)
  if (still || !from) return open()
  const at = from.getBoundingClientRect()
  const ball = cover.firstElementChild
  const to = ball.getBoundingClientRect()
  const x = at.x + at.width / 2 - to.x - to.width / 2
  const y = at.y + at.height / 2 - to.y - to.height / 2
  cover.animate({ opacity: [0, 1] }, 110)
  const move = ball.animate(
    { transform: [`translate(${x}px, ${y}px) scale(${at.width / to.width})`, 'none'] },
    { duration: 340, easing: 'cubic-bezier(0.2, 0.9, 0.25, 1)' }
  )
  move.finished.then(open, open)
}
/** The new page is there. */
export function arrived() {
  const cover = document.getElementById('going')
  if (!cover || cover.hidden) return
  const gone = cover.animate({ opacity: [1, 0] }, { duration: 220, easing: 'ease-out', fill: 'forwards' })
  const end = () => cover.remove()
  gone.finished.then(end, end)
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
