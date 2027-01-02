import { createAccount, createDoor, httpFor, type Account, type CodeStep, type SignedIn } from '@/domain/account.js'
import { isList, mostAccounts, signedOutOf, withAccount, withoutAccount, type Listed } from '@/domain/several.js'
import type { Me } from '@/types'
import { request } from '@/lib/api'
import { coverFor } from '@/lib/covered'
import { thisPhone } from '@/lib/device'
import { whenQuiet } from '@/lib/quiet'
import { clearReminders } from '@/lib/reminders'
import { oldSession, sessionSafe } from '@/lib/secret'
import { lock } from './lock'
import { disk, loadPhone } from './store'

// The accounts on this phone. One of them is open, or none. Each holds its own ledger, its own key and its own list of what
// was not sent yet, so nothing of one ever gets into another.

type State = {
  /** Every account on this phone, in the order in which they came. */
  list: Listed[]
  /** The id of the open one. */
  open: string
  /** Nobody is open, and the circles are on screen. */
  choosing: boolean
  /** The app is on its way to this account. Its circle covers the change. */
  going: string
  /** That circle covers everything now, so what is below it may change. */
  covered: boolean
  /** Somebody signs in to one more, or again to the one with this address. */
  adding: { email: string } | null
  /** Somebody has just deleted their account here. It is the day on which it is erased for good. */
  closed: string
}

const place = 'signed-in'
/**
 * How long the chosen circle is on screen, in milliseconds. After `begin` it covers everything, and the pages below it may
 * change. It goes once the first one is drawn, but not before `least`, so that opening an account is something to see and
 * not a flash. Then it takes `leave` to fade.
 */
export const moves = { begin: 280, least: 1000, leave: 340, most: 2600 }
/** After signing in there is no circle, and the first page is drawn under a cover for this long. */
const settling = 320

const nothing = { read: () => null, write: () => {}, remove() {} }
const nobody = createAccount({
  request,
  secret: nothing,
  disk: { read: () => null, write: () => true, remove() {} },
})
/** Those that were opened since the app started. They go on sending what waits, also while another one is open. */
const running = new Map<string, Account>()
/** Signed out here by hand, so nothing of it stays. Otherwise the server ended it, and it asks for its password. */
const byHand = new Set<string>()

/** Before there could be several, the phone had one key and remembered whose it was. */
function readList(): Listed[] {
  const kept = disk.read(place, isList)
  if (kept) return kept
  const owner: Me | null = disk.read('owner')
  const token = oldSession.read()
  if (!owner?.id || !token) return []
  // The old one stays as well, for the case that this version is taken back.
  sessionSafe(owner.id).write(token)
  const list = withAccount([], owner)
  disk.write(place, list)
  return list
}

let state: State = { list: readList(), open: '', choosing: false, going: '', covered: false, adding: null, closed: '' }
const watching = new Set<() => void>()
function set(change: Partial<State>) {
  if (change.list && change.list !== state.list) disk.write(place, change.list)
  state = { ...state, ...change }
  for (const listener of watching) listener()
}

/** Follows one account: its name may change, and it may end. */
function watch(id: string, account: Account) {
  running.set(id, account)
  account.subscribe(() => {
    const { me, closed } = account.get()
    if (!me) return ended(id, closed)
    const now = state.list.find((item) => item.id === id)
    if (!now || (now.name === me.name && now.email === me.email && now.role === me.role && !now.out)) return
    set({ list: withAccount(state.list, me) })
  })
  return account
}
const accountOf = (item: Listed) =>
  running.get(item.id) ??
  watch(item.id, createAccount({ request, secret: sessionSafe(item.id), disk, device: thisPhone, owner: item }))

function ended(id: string, closed: string) {
  const item = state.list.find((other) => other.id === id)
  if (!item || item.out) return
  running.delete(id)
  // Who signs in here again still has it. Without the account nobody needs it.
  if (closed) lock.forget(id)
  if (loadPhone().prefs.notify) void clearReminders(id)
  oldSession.remove()
  const forGood = byHand.delete(id) || !!closed
  const list = forGood ? withoutAccount(state.list, id) : signedOutOf(state.list, id)
  const wasOpen = state.open === id
  set({ list, closed, ...(wasOpen ? { open: '', going: '', covered: false } : {}) })
  if (!wasOpen) return
  lock.use('')
  show(nobody)
  const [only, ...others] = list
  if (!only) return
  // The one that is left opens by itself. With more of them, somebody has to say which.
  if (others.length) set({ choosing: true })
  else if (!only.out) go(only.id)
}

// ---- The open one

let open = nobody
let stop = () => {}
const listeners = new Set<() => void>()
const tell = () => listeners.forEach((listener) => listener())
function show(next: Account) {
  if (next === open) return
  stop()
  open = next
  stop = open.subscribe(tell)
  tell()
}

let timers: ReturnType<typeof setTimeout>[] = []
const later = (work: () => void, time: number) => void timers.push(setTimeout(work, time))
let begun = 0
function arrive() {
  timers.forEach(clearTimeout)
  timers = []
  coverFor(0)
  set({ going: '', covered: false })
}
/**
 * Opens another account. Its circle covers the change. First the sheets and the chat of the one before go, and then the
 * pages are drawn once, for the new one. See useSavedLedger and appScreen.
 */
function go(id: string, known = false) {
  const item = state.list.find((other) => other.id === id)
  if (!item || state.going) return
  if (item.out) return set({ adding: { email: item.email } })
  if (state.open === id) return set({ choosing: false, adding: null })
  timers.forEach(clearTimeout)
  timers = []
  coverFor(moves.most)
  begun = Date.now()
  set({ going: id, adding: null, closed: '' })
  later(() => set({ covered: true }), moves.begin)
  later(() => {
    lock.use(id)
    // Whoever has just typed the password does not have to unlock it as well.
    if (known) lock.open()
    show(accountOf(item))
    set({ open: id, choosing: false })
    // The sheets and the page on top of the one before had a moment to go.
  }, moves.begin + 20)
  // For the case that nobody says that it is drawn.
  later(arrive, moves.most)
}

/** Somebody has just signed in. */
function enter(data: SignedIn) {
  const { me } = data
  const known = running.get(me.id)
  const account = known ?? createAccount({ request, secret: sessionSafe(me.id), disk, device: thisPhone, owner: me })
  account.enter(data)
  if (!known) watch(me.id, account)
  set({ list: withAccount(state.list, me) })
  if (state.open && state.open !== me.id) return go(me.id, true)
  lock.use(me.id)
  lock.open()
  coverFor(settling)
  show(account)
  set({ open: me.id, choosing: false, adding: null, closed: '' })
}

const door = createDoor({ request, device: thisPhone })
/** Whose code is asked for. */
let proving = ''

const passed = Object.fromEntries(
  Object.keys(nobody).map((name) => [name, (...args: unknown[]) => (open as any)[name](...args)])
) as Account

/** The open account. Everything around it asks here, and never has to know that there are others. */
export const account: Account = {
  ...passed,
  get: () => open.get(),
  subscribe(listener) {
    listeners.add(listener)
    return () => void listeners.delete(listener)
  },
  /** Before the app may be closed at any time. The one that was open before may still have something to write, too. */
  flush: () => running.forEach((one) => one.flush()),
  lastEmail: () => state.adding?.email ?? state.list[0]?.email ?? disk.read('owner')?.email ?? '',
  /** An answer that comes after another account was opened must not reach that one. */
  async call(path, options) {
    const asked = open
    const isGone = () => asked !== open
    try {
      const answer = await asked.call<any>(path, options)
      if (isGone()) throw new Error('Another account is open now.')
      return answer
    } catch (error) {
      throw isGone() ? Object.assign(new Error('Another account is open now.'), { status: 0, code: '' }) : error
    }
  },
  async signIn(email, password) {
    proving = email
    const data = await door.signIn(email, password)
    if (data.step) return data as CodeStep
    enter(data)
  },
  async enterCode(ticket, code) {
    enter(await door.enterCode(ticket, code, proving))
  },
  signOut() {
    byHand.add(state.open)
    open.signOut()
  },
  sendCodeAgain: door.sendCodeAgain,
  resetPassword: async (proof, password, email) => void (await door.resetPassword(proof, password, email)),
}
export const assistantHttp = httpFor(account)

export const several = {
  get: () => state,
  subscribe(listener: () => void) {
    watching.add(listener)
    return () => void watching.delete(listener)
  },
  isFull: () => state.list.length >= mostAccounts,
  go: (id: string) => go(id),
  /** The first page of this account is on screen, so its circle can go. */
  drawn(id: string) {
    if (state.going !== id || state.open !== id) return
    const rest = begun + moves.least - Date.now()
    if (rest > 0) later(arrive, rest)
    else arrive()
  },
  /**
   * Reads the copies of the other accounts while the phone has nothing else to do, one after the other. Opening one of them
   * is then only drawing it. Gives back how to stop that.
   */
  prepare() {
    let stop = () => {}
    const next = () => {
      const item = state.list.find((other) => !other.out && !running.has(other.id))
      if (!item) return
      stop = whenQuiet(() => {
        accountOf(item)
        next()
      })
    }
    next()
    return () => stop()
  },
  /** Back to the circles. What is open stays as it is for the next time. */
  choose() {
    if (!state.open || state.list.length < 2) return
    set({ choosing: true, open: '' })
    show(nobody)
    lock.use('')
  },
  /**
   * Somebody has deleted an account that is suspended. Nobody was signed in to it, so this forgets what was still here:
   * its circle, its lock and what waited to be sent.
   */
  gone(email: string, closed: string) {
    const item = state.list.find((other) => other.email === email.toLowerCase())
    if (item) {
      disk.remove('waiting:' + item.id)
      lock.forget(item.id)
    }
    const list = item ? withoutAccount(state.list, item.id) : state.list
    set({ list, closed, ...(list.length ? { adding: null } : {}) })
  },
  add: () => set({ adding: { email: '' } }),
  stopAdding: () => set({ adding: null }),
  /** Sends what the accounts that are not open could not send the last time. */
  sendRest() {
    for (const item of state.list)
      if (!item.out && item.id !== state.open && disk.read('waiting:' + item.id, Array.isArray)?.length)
        void accountOf(item).sync()
  },
  /** Gives the money of a super admin from before version 3 an account of its own. Afterwards both are here. */
  async separate(input: { name: string; email: string; password: string }) {
    const before = open.get().me!
    const { data } = await account.call<SignedIn>('/me/apart', { method: 'POST', body: input })
    thisPhone.moved(before.email, input.email)
    if (data.device) thisPhone.keep(data.device, data.me.email)
    const boss = createAccount({ request, secret: sessionSafe(data.me.id), disk, device: thisPhone, owner: data.me })
    boss.enter(data)
    watch(data.me.id, boss)
    account.update({ me: { ...before, name: input.name, email: input.email, role: 'Member', verified: false } })
    set({ list: withAccount(state.list, data.me) })
    several.choose()
  },
}

// Opening the app: the only account right away, and otherwise the circles.
const [first, ...rest] = state.list
if (first && rest.length) state = { ...state, choosing: true }
else if (first && !first.out) {
  lock.use(first.id)
  show(accountOf(first))
  // The key was gone, so there is nothing to open.
  if (open.get().me) state = { ...state, open: first.id }
  else state = { ...state, list: signedOutOf(state.list, first.id) }
}
