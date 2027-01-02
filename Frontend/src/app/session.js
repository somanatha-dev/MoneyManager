// Who is signed in, and their ledger. Everything comes from the server. This browser never stores the ledger itself.
import { createAccount, httpFor } from '../domain/account.js'
import { createOverview } from '../domain/overview.js'
import { createReporter } from '../domain/report.js'
import { createReports } from '../domain/reports.js'
import { createRules } from '../domain/rules.js'
import { opening, readGuard, request } from './http.js'
import { addressOf, choose, forget, openHere, others, remember } from './several.js'

const prefix = 'moneymanager:'
/** Changes that were not sent yet, for as long as this tab is open. A reload sends them again. */
const queue = {
  read(name, isValid) {
    try {
      const value = JSON.parse(sessionStorage.getItem(prefix + name))
      return isValid(value) ? value : null
    } catch {
      return null
    }
  },
  write(name, value) {
    try {
      if (value.length) sessionStorage.setItem(prefix + name, JSON.stringify(value))
      else sessionStorage.removeItem(prefix + name)
      return true
    } catch {
      return false
    }
  },
  remove: (name) => sessionStorage.removeItem(prefix + name),
}

export const account = createAccount({ request, queue })
export const assistantHttp = httpFor(account)
export const reports = createReports(account)
export const rules = createRules(account)
export const overview = createOverview(account)

/** Tells the super admin what broke. The open page and the open sheet are noted beside the address, see hooks.js. */
export const reporter = createReporter({
  account,
  kept: queue,
  about: () => ({
    screen: [history.state?.page ?? 'Home', history.state?.sheet].filter(Boolean).join(', '),
  }),
})
window.addEventListener('error', ({ error }) => reporter.tell('error', error))
window.addEventListener('unhandledrejection', ({ reason }) => reporter.tell('error', reason))

/** Other tabs in this browser with the same account use the same sign-in. */
const tabs = new BroadcastChannel('money-access')
function show(address) {
  // No figure may stay on screen, or come back with the back button.
  document.getElementById('root').hidden = true
  location.replace(address)
}
tabs.onmessage = ({ data }) => {
  const mine = account.get().me?.id
  if (mine && data.login === mine) show('/')
  else if (mine && data.logout === mine) askAgain(mine)
}
/** To the page for signing in, with the address filled in. */
function askAgain(id, why = '') {
  const email = addressOf(id)
  if (email) sessionStorage.setItem('moneymanager:email', email)
  show('/account/login' + why)
}
/** This account is no longer in this browser. Another one is next, if there is one. */
function leave(id, why = '') {
  const next = others(id)
  forget(id)
  tabs.postMessage({ logout: id })
  if (next.length) show('/')
  else show('/account/login' + why)
}
window.addEventListener('pageshow', (event) => event.persisted && location.reload())
window.addEventListener('beforeunload', (event) => {
  const { offline, waiting } = account.get()
  if (offline && waiting.length) event.preventDefault()
})

let last
/** What is on screen. After signing out that stays as it was, hidden, until the sign-in page has opened. */
export function shown() {
  const now = account.get()
  if (now.me) last = now
  return last
}

let leaving = false
/** Brings the ledger, or goes to the sign-in page. */
export async function start() {
  try {
    await account.begin(await opening())
  } catch (error) {
    // Someone who signed in with a password that somebody else chose picks their own first.
    if (error.code !== 'NEW_PASSWORD' && error.status !== 401) throw error
    if (error.status === 401) askAgain(openHere())
    else show('/account/choose')
    return new Promise(() => {})
  }
  remember(account.get().me)
  let open = account.get().me
  account.subscribe(() => {
    const { me, closed } = account.get()
    if (!me) return closed ? leave(open.id, '?closed') : !leaving && askAgain(open.id)
    if (me !== open) remember(me)
    open = me
  })
  // Ready before the first save, which then also arrives when the tab is closed right after it.
  readGuard().catch(() => {})
}

/** Deletes the account. Gives back something when that also takes a code. */
export const closeAccount = (password, code) => account.closeAccount(password, code)

/** What was changed here is only in this tab until it is sent. */
export async function sendAll() {
  await account.sync()
  if (account.get().waiting.length)
    throw new Error('Not connected. Your last changes are not saved yet, so please wait.')
}
export async function signOut() {
  await sendAll()
  const { id } = account.get().me
  await account.call('/auth/session', { method: 'DELETE' })
  leaving = true
  account.signOut()
  leave(id)
}
/** Gives the money of a super admin from before version 3 an account of its own. Afterwards both are in this browser. */
export async function separate(input) {
  await sendAll()
  const { me } = account.get()
  const { data } = await account.call('/me/apart', { method: 'POST', body: input })
  remember(data.me)
  remember({ ...me, name: input.name, email: input.email, role: 'Member' })
  choose()
}
