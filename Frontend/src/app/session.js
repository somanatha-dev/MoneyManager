// Who is signed in, and their ledger. Everything comes from the server. This browser never stores the ledger itself.
import { createAccount, httpFor } from '../domain/account.js'
import { createReporter } from '../domain/report.js'
import { createReports } from '../domain/reports.js'
import { opening, readGuard, request } from './http.js'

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

/** Other tabs in this browser use the same sign-in. */
const tabs = new BroadcastChannel('money-access')
function show(address) {
  // No figure may stay on screen, or come back with the back button.
  document.getElementById('root').hidden = true
  location.replace(address)
}
tabs.onmessage = ({ data }) => show(data === 'login' ? '/' : '/account/login')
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

/** Brings the ledger, or goes to the sign-in page. */
export async function start() {
  try {
    await account.begin(await opening())
  } catch (error) {
    // Someone who signed in with a password that somebody else chose picks their own first.
    if (error.code !== 'NEW_PASSWORD' && error.status !== 401) throw error
    show(error.status === 401 ? '/account/login' : '/account/choose')
    return new Promise(() => {})
  }
  account.subscribe(() => {
    const { me, closed } = account.get()
    if (!me) show('/account/login' + (closed ? '?closed' : ''))
  })
  // Ready before the first save, which then also arrives when the tab is closed right after it.
  readGuard().catch(() => {})
}

/** Deletes the account. Gives back something when that also takes a code. */
export async function closeAccount(password, code) {
  const step = await account.closeAccount(password, code)
  if (!step) tabs.postMessage('logout')
  return step
}

export async function signOut() {
  await account.sync()
  if (account.get().waiting.length)
    throw new Error('Not connected. Your last changes are not saved yet, so please wait.')
  await account.call('/auth/session', { method: 'DELETE' })
  tabs.postMessage('logout')
  account.signOut()
}
