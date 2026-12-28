import type { Command } from '@/domain/commands.js'
import { uid } from '@/domain/model.js'
import { follow, type News } from '@/domain/sync.js'
import { ApiError, request as ask, type Answer, type Options } from '@/lib/api'
import { secret as vault } from '@/lib/secret'
import type { LedgerData, Me, Person, Preferences } from '@/types'
import { changesBetween, isSame } from './changes'
import { read, remove, store } from './store'

/** A change that is on this phone and not yet confirmed by the server. */
type Waiting = {
  /** The server saves each key once, however often it arrives. */
  key: string
  command: Command
  news: News
  message: string
  /** What it was sent after. Sending it again must say the same. */
  revision?: number
}
type SharedPrefs = Partial<Pick<Preferences, 'chart' | 'dayFirst' | 'showDay' | 'showInsights'>>
/** The ledger exactly as the server last sent it. `mark` is what to catch up from. */
type Held = { db: LedgerData | null; revision: number; mark: string }
type Kept = Held & { me: Me; people: Person[]; prefs: SharedPrefs; prefsToSend: SharedPrefs }

export type AccountState = {
  /** Nobody while signed out. */
  me: Me | null
  people: Person[]
  prefs: SharedPrefs
  /** What is on screen: the ledger from the server, with everything that still waits. */
  db: LedgerData | null
  /** The server has answered at least once, so no ledger really means there is none. */
  loaded: boolean
  waiting: Waiting[]
  offline: boolean
  /** Why a change was not saved after all. */
  problem: string
}

const nothing: Held = { db: null, revision: 0, mark: '' }
const signedOut: AccountState = {
  me: null,
  people: [],
  prefs: {},
  db: null,
  loaded: false,
  waiting: [],
  offline: false,
  problem: '',
}
const isKept = (value: any) => typeof value?.me?.id === 'string' && typeof value.revision === 'number'
const isRefused = ({ status }: ApiError) => status >= 400 && status < 500 && ![401, 408, 429].includes(status)
const stale = (error: unknown) => error instanceof ApiError && error.status === 412

/** Whether the record a change is about was changed somewhere else in the meantime. */
function isTouched([path]: Command, { ledger, changes }: News) {
  const [, , id] = path.split('/')
  if (!id || !/^\/(entries|bills|categories)\//.test(path)) return false
  if (ledger) return true
  if (!changes) return false
  const { rows, bills, cats, removed } = changes
  return [...rows, ...bills, ...cats].some((item) => item.id === id) || Object.values(removed).flat().includes(id)
}

/**
 * The ledger of whoever is signed in. A change shows at once, waits in a list on this phone, and is sent in the
 * background, so saving works without a connection and nothing is lost when the app is closed.
 */
export function createAccount({ request = ask, secret = vault } = {}) {
  let state = signedOut
  let held = nothing
  let token = secret.read()
  let failures = 0
  let running: Promise<unknown> | null = null
  let next: Promise<void> | null = null
  let looks = false
  let retry: ReturnType<typeof setTimeout> | undefined
  let writing: ReturnType<typeof setTimeout> | undefined
  let peopleSeen = 0
  let prefsToSend: SharedPrefs = {}
  const listeners = new Set<() => void>()

  function set(change: Partial<AccountState>) {
    state = { ...state, ...change }
    for (const listener of listeners) listener()
  }
  /** What is on screen: everything that waits, on top of what the server has. */
  const together = (waiting = state.waiting) =>
    waiting.reduce((db, { news }) => (db || news.ledger ? follow(db, news) : db), held.db)

  // ---- What this phone keeps

  const place = (name: string, me = state.me) => name + ':' + me?.id
  const keepWaiting = (waiting: Waiting[]) => store(place('waiting'), waiting)
  /** The whole ledger, so it is written once things are quiet. If that is too late, the server sends it again. */
  function keep() {
    clearTimeout(writing)
    writing = setTimeout(flush, 1500)
  }
  function flush() {
    clearTimeout(writing)
    writing = undefined
    const { me, people, prefs, loaded } = state
    if (me && loaded) store(place('account'), { ...held, me, people, prefs, prefsToSend } satisfies Kept)
  }
  function load(me: Me) {
    const kept = read<Kept | null>(place('account', me), null, isKept).value
    const waiting = read<Waiting[]>(place('waiting', me), [], Array.isArray).value
    held = kept ? { db: kept.db, revision: kept.revision, mark: kept.mark } : nothing
    prefsToSend = kept?.prefsToSend ?? {}
    const { people = [], prefs = {} } = kept ?? {}
    set({ ...signedOut, me: kept?.me ?? me, people, prefs, waiting, loaded: !!kept, db: together(waiting) })
  }

  // ---- Asking the server

  async function call<T = any>(path: string, options: Options = {}): Promise<Answer<T>> {
    const used = token
    const asker = state.me!.id
    const isGone = () => state.me?.id !== asker
    try {
      const headers = { 'X-Account': asker, ...options.headers }
      const answer = await request<T>(path, { ...options, token, headers })
      // Whoever asked has signed out. This must not reach the ledger of the next person.
      if (isGone()) throw new ApiError('You have signed out.')
      return answer
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401 || isGone()) throw error
      // Someone who has just confirmed their password has a new session. The old one no longer counts.
      if (token && token !== used) return call(path, options)
      leave()
      throw error
    }
  }
  /** Takes in what the server sent. Only one question about the ledger is asked at a time, so it is always newer. */
  function receive({ data, meta }: Answer<News>) {
    const db = data.ledger === null ? null : follow(held.db, data)
    held = { db, revision: meta.revision, mark: meta.mark ?? '' }
    keep()
  }
  async function catchUp() {
    const answer = await call('/bootstrap?since=' + held.mark, { seconds: held.db ? 20 : 60 })
    const { me, preferences, ...news } = answer.data as { me: Me; preferences: SharedPrefs } & News
    const before = held.db
    receive({ ...answer, data: news })
    const changed = held.db !== before || !state.loaded
    set({
      loaded: true,
      ...(isSame(me, state.me) ? {} : { me }),
      ...(isSame(preferences, state.prefs) ? {} : { prefs: { ...preferences, ...prefsToSend } }),
      ...(changed ? { db: together() } : {}),
    })
    // Someone else was first with these, and sending them now would undo that.
    if (before)
      for (const item of state.waiting)
        if (isTouched(item.command, news)) refuse(item, 'It was changed on another device first.')
    if (me.role === 'Admin' && Date.now() - peopleSeen > 60000) await loadPeople()
  }
  async function loadPeople() {
    const { data } = await call('/admin/people')
    peopleSeen = Date.now()
    if (isSame(data.people, state.people)) return
    set({ people: data.people })
    keep()
  }

  // ---- Sending what waits

  function drop({ key }: Waiting, problem = '') {
    const waiting = state.waiting.filter((item) => item.key !== key)
    keepWaiting(waiting)
    set({ waiting, db: together(waiting), ...(problem ? { problem } : {}) })
  }
  function refuse(item: Waiting, reason: string) {
    const what = item.message.replace(/^Updated\. |\.$/g, '')
    const text = what ? `Not saved: ${what}. ${reason}` : reason
    drop(item, [state.problem, text].filter(Boolean).join(' '))
  }
  async function sendFirst() {
    let [item] = state.waiting
    if (item.revision === undefined) {
      // Remembered before it is sent. If the answer gets lost, the same question gets the same answer.
      item = { ...item, revision: held.revision }
      const waiting = [item, ...state.waiting.slice(1)]
      keepWaiting(waiting)
      set({ waiting })
    }
    const [path, body, method = 'post'] = item.command
    const headers = { 'If-Match': `"${item.revision}"`, 'Idempotency-Key': item.key }
    try {
      const answer = await call<News>(path, { method: method.toUpperCase(), body, headers })
      const { changes } = answer.data
      const asExpected = !!changes && state.waiting.length === 1 && isSame(changes, item.news.changes)
      receive(answer)
      // It already looks like this, so nothing has to be drawn again.
      if (asExpected && state.db) held = { ...held, db: state.db }
      const waiting = state.waiting.filter(({ key }) => key !== item.key)
      keepWaiting(waiting)
      set({ waiting, ...(asExpected ? {} : { db: together(waiting) }) })
    } catch (error) {
      if (stale(error)) {
        // Another device was first. This change goes after it, unless both were about the same thing.
        await catchUp()
        const { revision, ...again } = item
        return set({ waiting: state.waiting.map((other) => (other.key === item.key ? again : other)) })
      }
      if (error instanceof ApiError && isRefused(error)) return refuse(item, error.message)
      throw error
    }
  }
  async function sendPrefs() {
    const sent = prefsToSend
    await call('/me/preferences', { method: 'PATCH', body: sent })
    if (prefsToSend === sent) prefsToSend = {}
    keep()
  }

  /** Runs one task at a time, so that every answer meets the ledger it was meant for. */
  async function alone<T>(task: () => Promise<T>): Promise<T> {
    while (running) await running.catch(() => {})
    const now = task()
    running = now
    try {
      return await now
    } finally {
      running = null
    }
  }
  async function work(look: boolean) {
    const { me } = state
    try {
      // Without the ledger there is nothing to send a change after.
      if (!state.loaded) await catchUp()
      do {
        while (state.waiting.length) await sendFirst()
        if (Object.keys(prefsToSend).length) await sendPrefs()
        if (look) await catchUp()
        look = false
      } while (state.waiting.length)
      failures = 0
      if (state.offline) set({ offline: false })
    } catch {
      if (state.me?.id !== me!.id) return
      failures++
      if (!state.offline) set({ offline: true })
      clearTimeout(retry)
      retry = setTimeout(() => sync(), Math.min(30000, 1500 * 2 ** failures))
    }
  }
  /** Sends what waits, and with `look` also asks what is new. */
  function sync(look = false): Promise<void> {
    clearTimeout(retry)
    looks ||= look
    // One that has not begun yet takes this one along.
    next ??= Promise.resolve().then(() =>
      alone(async () => {
        const all = looks
        next = null
        looks = false
        if (state.me) await work(all)
      })
    )
    return next
  }

  // ---- Coming and going

  async function signIn(email: string, password: string) {
    const { data } = await request('/auth/sessions', { method: 'POST', body: { email, password } })
    const old = token
    token = data.token as string
    secret.write(token)
    if (old) request('/auth/session', { method: 'DELETE', token: old }).catch(() => {})
    if (state.me?.id === data.me.id) return
    store('owner', data.me)
    peopleSeen = 0
    load(data.me)
  }
  /** Access has ended. What waits stays here until the same person signs in again. */
  function leave() {
    if (!state.me) return
    if (writing) flush()
    token = null
    secret.remove()
    held = nothing
    prefsToSend = {}
    clearTimeout(retry)
    set(signedOut)
  }
  function signOut() {
    const old = token
    clearTimeout(writing)
    writing = undefined
    for (const name of ['account', 'waiting']) remove(place(name))
    leave()
    if (old) request('/auth/session', { method: 'DELETE', token: old }).catch(() => {})
  }
  /** This signs out every device, so this phone signs in again with the new password. */
  const changePassword = (password: string, currentPassword: string) =>
    alone(async () => {
      const { email } = state.me!
      await call('/me/password', { method: 'PUT', body: { password, currentPassword } })
      await signIn(email, password)
    })

  // ---- Changing the ledger

  /** Makes a change here and sends it when it can. Gives back its key, or nothing if this phone is full. */
  function save(command: Command, next: LedgerData, message = '') {
    const news: News = state.db ? { changes: changesBetween(state.db, next) } : { ledger: next }
    const item: Waiting = { key: uid(), command, news, message }
    const waiting = [...state.waiting, item]
    if (!keepWaiting(waiting)) return ''
    set({ waiting, db: next, problem: '' })
    void sync()
    return item.key
  }
  /** Takes back the last change. With the ledger from `after` and `before` it, this shows at once. */
  function undo(key: string, after?: LedgerData, before?: LedgerData) {
    const last = state.waiting.at(-1)
    if (last?.key === key && last.revision === undefined) return drop(last)
    save(['/operations/' + key + '/undo', {}], before && state.db === after ? before : state.db!)
  }
  function changePrefs(change: SharedPrefs) {
    prefsToSend = { ...prefsToSend, ...change }
    set({ prefs: { ...state.prefs, ...change } })
    keep()
    void sync()
  }
  /** Puts another ledger in the place of this one. Too much to wait in a list, so it needs a connection. */
  async function restore(ledger: LedgerData) {
    await sync()
    if (state.waiting.length) throw new ApiError('No connection. Check your internet and try again.')
    return alone(async () => {
      const at = { 'If-Match': `"${held.revision}"` }
      const staged = await call('/imports/validate', { method: 'POST', body: { ledger }, headers: at, seconds: 300 })
      const key = uid()
      const headers = { ...at, 'Idempotency-Key': key }
      const path = '/imports/' + staged.data.importId + '/commit'
      const answer = await call<News>(path, { method: 'POST', body: { confirmed: true }, headers, seconds: 60 })
      receive(answer)
      set({ db: together(), loaded: true, problem: '' })
      return answer.meta.operation ? key : ''
    })
  }

  const owner = read<Me | null>('owner', null).value
  if (token && owner) load(owner)

  return {
    get: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    /** Who signed in last, to fill in the address next time. */
    lastEmail: () => read<Me | null>('owner', null).value?.email ?? '',
    call,
    /** For everything around the ledger: who this is, and the people an admin sees. */
    update(change: Partial<Pick<AccountState, 'me' | 'people' | 'problem'>>) {
      set(change)
      if (change.me) keep()
    },
    sync,
    /** Before the app goes to the background, where it may be closed at any time. */
    flush: () => void (writing && flush()),
    signIn,
    signOut,
    changePassword,
    loadPeople,
    save,
    undo,
    changePrefs,
    restore,
  }
}

export const account = createAccount()
