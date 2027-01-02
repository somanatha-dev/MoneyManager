// The ledger of whoever is signed in, as both apps hold it. The server has the real one. What is here follows it, and
// adds what was changed on this device and is still on its way.
import { changesBetween, isSame } from './changes.js'
import { uid } from './model.js'
import { isSuper } from './people.js'
import { follow } from './sync.js'

const nothing = { db: null, revision: 0, mark: '' }
const signedOut = {
  me: null,
  people: [],
  prefs: {},
  db: null,
  loaded: false,
  revision: 0,
  waiting: [],
  offline: false,
  problem: '',
  closed: '',
}
const isKept = (value) => typeof value?.me?.id === 'string' && typeof value.revision === 'number'
/** The server has decided, so sending the same again would not help. */
export const isRefused = ({ status }) => status >= 400 && status < 500 && ![401, 408, 429].includes(status)
const problem = (message) => Object.assign(new Error(message), { status: 0, code: '' })

/** A device that keeps nothing. */
const nowhere = { read: () => null, write: () => true, remove() {} }

/** Whether the record a change is about was changed somewhere else in the meantime. */
function isTouched([path], { ledger, changes }) {
  const [, kind, id] = path.split('/')
  // Several at once are new, so nobody can have changed them.
  if (!id || id === 'batch' || !['entries', 'bills', 'categories', 'goals'].includes(kind)) return false
  if (ledger) return true
  if (!changes) return false
  const { rows, bills, cats, goals = [], removed } = changes
  const changed = [...rows, ...bills, ...cats, ...goals]
  return changed.some((item) => item.id === id) || Object.values(removed).flat().includes(id)
}

/**
 * Signing in, before it is known who that is. `device` is how a phone says which one it is: `about(email)` gives its name
 * and the key it was given for that account the last time, and `keep(key, email)` remembers the next one. A browser has
 * cookies for that.
 */
export function createDoor({ request, device }) {
  const about = (email) => (device ? { device: device.about(email) } : {})
  async function ask(path, body, email) {
    const { data } = await request(path, { method: 'POST', body })
    if (data.device) device?.keep(data.device, email)
    return data
  }
  return {
    /**
     * Gives back who it is, or what the next step needs when this device still has to prove itself with a code: a
     * `ticket`, where the code went, and when the next one can be sent.
     */
    signIn: (email, password) => ask('/auth/sessions', { email, password, ...about(email) }, email),
    /** `code` came by email, or is one of the codes on paper. */
    enterCode: (ticket, code, email) => ask('/auth/sessions/code', { ticket, code, ...about(email) }, email),
    sendCodeAgain: (ticket) => ask('/auth/sessions/code/again', { ticket }),
    /** After a code for a forgotten password. This device is a known one afterwards, so signing in needs no second code. */
    resetPassword: (proof, password, email) =>
      ask('/auth/recovery/complete', { token: proof, password, ...about(email) }, email),
  }
}

/**
 * The ledger of whoever is signed in. A change shows at once, waits in a list on this device, and is sent in the
 * background, so nobody waits for a save, and it also works without a connection.
 *
 * `request` asks the server. It answers with `{ data, meta }`, or throws an error with `status` and `code`. `secret`
 * holds the key of whoever is signed in, for an app that has no cookies. `disk` keeps a copy of the ledger, so that the
 * next start does not have to wait for it, and `queue` keeps what was not sent yet. For `device` see createDoor. `owner` is
 * whose account this is, for a device that holds several. Without it, it is whoever signed in last.
 */
export function createAccount({ request, secret = nowhere, disk = nowhere, queue = disk, device, owner }) {
  const door = createDoor({ request, device })
  let state = signedOut
  let held = nothing
  let token = secret.read()
  let failures = 0
  let running = null
  let next = null
  let looks = false
  let retry
  let writing
  let peopleSeen = 0
  let prefsToSend = {}
  /** Who wants to know when a change is taken back or refused, by its key. */
  const takenBack = new Map()
  const listeners = new Set()

  function set(change) {
    state = { ...state, ...change }
    for (const listener of listeners) listener()
  }
  /** What is on screen: everything that waits, on top of what the server has. */
  const together = (waiting = state.waiting) =>
    waiting.reduce((db, { news }) => (db || news.ledger ? follow(db, news) : db), held.db)

  // ---- What this device keeps

  const place = (name, me = state.me) => name + ':' + me?.id
  const keepWaiting = (waiting) => queue.write(place('waiting'), waiting)
  /** The whole ledger, so it is written once things are quiet. If that is too late, the server sends it again. */
  function keep() {
    clearTimeout(writing)
    writing = setTimeout(flush, 1500)
  }
  function flush() {
    clearTimeout(writing)
    writing = undefined
    const { me, people, prefs, loaded } = state
    if (me && loaded) disk.write(place('account'), { ...held, me, people, prefs, prefsToSend })
  }
  function load(me) {
    const kept = disk.read(place('account', me), isKept)
    const waiting = queue.read(place('waiting', me), Array.isArray) || []
    held = kept ? { db: kept.db, revision: kept.revision, mark: kept.mark } : nothing
    prefsToSend = kept?.prefsToSend ?? {}
    const { people = [], prefs = {} } = kept ?? {}
    const { revision } = held
    set({ ...signedOut, me: kept?.me ?? me, people, prefs, waiting, revision, loaded: !!kept, db: together(waiting) })
  }

  // ---- Asking the server

  async function call(path, options = {}) {
    const used = token
    const asker = state.me.id
    const isGone = () => state.me?.id !== asker
    try {
      const headers = { 'X-Account': asker, ...options.headers }
      const answer = await request(path, { ...options, token, headers })
      // Whoever asked has signed out. This must not reach the ledger of the next person.
      if (isGone()) throw problem('You have signed out.')
      return answer
    } catch (error) {
      if (error.status !== 401 || isGone()) throw error
      // Someone who has just confirmed their password has a new session. The old one no longer counts.
      if (token && token !== used) return call(path, options)
      leave()
      throw error
    }
  }
  /** Takes in what the server sent. Only one question about the ledger is asked at a time, so it is always newer. */
  function receive({ data, meta }) {
    const before = held
    const db = data.ledger === null ? null : follow(before.db, data)
    held = { db, revision: meta.revision, mark: meta.mark ?? '' }
    // Most answers have nothing new, and then the copy on this device is still right.
    if (db !== before.db || held.revision !== before.revision || held.mark !== before.mark) keep()
  }
  /** Asks what is new, unless the `answer` is here already. */
  async function catchUp(answer) {
    answer ??= await call('/bootstrap?since=' + held.mark, { seconds: held.db ? 20 : 60 })
    const { me, preferences, ...news } = answer.data
    const before = held.db
    receive({ ...answer, data: news })
    const person = {
      ...(isSame(me, state.me) ? {} : { me }),
      ...(isSame(preferences, state.prefs) ? {} : { prefs: { ...preferences, ...prefsToSend } }),
    }
    if (!state.loaded || Object.keys(person).length) keep()
    const changed = held.db !== before || !state.loaded
    // Without anything new, whatever is on screen does not have to look again.
    if (changed || held.revision !== state.revision || Object.keys(person).length)
      set({ loaded: true, revision: held.revision, ...person, ...(changed ? { db: together() } : {}) })
    // Someone else was first with these, and sending them now would undo that.
    if (before)
      for (const item of state.waiting)
        if (isTouched(item.command, news)) refuse(item, 'It was changed on another device first.')
    // Nothing else waits for these. If it does not work, the list stays as it is until the next time.
    if (!isSuper(me)) {
      // Whoever is no longer the super admin keeps nothing about the others.
      if (state.people.length) set({ people: [] })
    } else if (Date.now() - peopleSeen > 60000) loadPeople().catch(() => {})
  }
  async function loadPeople() {
    const { data } = await call('/admin/people')
    peopleSeen = Date.now()
    if (isSame(data.people, state.people)) return
    set({ people: data.people })
    keep()
  }

  // ---- Sending what waits

  function drop({ key }, problem = '') {
    const waiting = state.waiting.filter((item) => item.key !== key)
    keepWaiting(waiting)
    set({ waiting, db: together(waiting), ...(problem ? { problem } : {}) })
  }
  function refuse(item, reason) {
    const what = item.message.replace(/^Updated\. |\.$/g, '')
    const text = what ? `Not saved: ${what}. ${reason}` : reason
    drop(item, [state.problem, text].filter(Boolean).join(' '))
    tellTakenBack(item.key)
  }
  function tellTakenBack(key) {
    takenBack.get(key)?.()
    takenBack.delete(key)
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
      const answer = await call(path, { method: method.toUpperCase(), body, headers })
      const { changes } = answer.data
      const asExpected = !!changes && state.waiting.length === 1 && isSame(changes, item.news.changes)
      receive(answer)
      // It already looks like this, so nothing has to be drawn again.
      if (asExpected && state.db) held = { ...held, db: state.db }
      const waiting = state.waiting.filter(({ key }) => key !== item.key)
      keepWaiting(waiting)
      set({ waiting, revision: held.revision, ...(asExpected ? {} : { db: together(waiting) }) })
    } catch (error) {
      if (error.status === 412) {
        // Another device was first. This change goes after it, unless both were about the same thing.
        await catchUp()
        const again = { ...item, revision: undefined }
        return set({ waiting: state.waiting.map((other) => (other.key === item.key ? again : other)) })
      }
      if (isRefused(error)) return refuse(item, error.message)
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
  async function alone(task) {
    while (running) await running.catch(() => {})
    const now = task()
    running = now
    try {
      return await now
    } finally {
      running = null
    }
  }
  async function work(look) {
    const { me } = state
    // First they choose a password of their own. Until then the server gives nothing out.
    if (me.temporary) return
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
      if (state.me?.id !== me.id) return
      failures++
      if (!state.offline) set({ offline: true })
      clearTimeout(retry)
      retry = setTimeout(() => sync(), Math.min(30000, 1500 * 2 ** failures))
    }
  }
  /** Sends what waits, and with `look` also asks what is new. */
  function sync(look = false) {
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

  /** Signs in, or gives back what the next step needs. */
  async function signIn(email, password) {
    const data = await door.signIn(email, password)
    if (data.step) return data
    enter(data)
  }
  const enterCode = async (ticket, code, email) => enter(await door.enterCode(ticket, code, email))
  /** Goes on with what signing in gave. */
  function enter(data) {
    const old = token
    token = data.token
    secret.write(token)
    if (old) request('/auth/session', { method: 'DELETE', token: old }).catch(() => {})
    if (state.me?.id === data.me.id) return
    disk.write('owner', data.me)
    peopleSeen = 0
    load(data.me)
  }
  /** Begins with an `answer` that came before anything else. In a browser it also says who is signed in. */
  async function begin(answer) {
    load(answer.data.me)
    await alone(() => catchUp(answer))
    if (state.waiting.length) await sync()
  }
  /**
   * Access has ended, maybe because the phone was lost. The copy of the ledger goes, and the server still has it. What
   * waits is nowhere else, so it stays until the same person signs in again.
   */
  function leave(closed = '') {
    if (!state.me) return
    clearTimeout(writing)
    writing = undefined
    disk.remove(place('account'))
    token = null
    secret.remove()
    held = nothing
    prefsToSend = {}
    takenBack.clear()
    clearTimeout(retry)
    set({ ...signedOut, closed })
  }
  function signOut() {
    const old = token
    queue.remove(place('waiting'))
    leave()
    if (old) request('/auth/session', { method: 'DELETE', token: old }).catch(() => {})
  }
  /** Forgets the copy on this device and brings a new one. What waits is kept. */
  function startAgain() {
    if (!state.me) return
    clearTimeout(writing)
    writing = undefined
    disk.remove(place('account'))
    held = nothing
    set({ db: together(), loaded: false, revision: 0 })
    void sync(true)
  }
  /** Takes the place of the password that somebody else chose. This device stays signed in. */
  async function choosePassword(password) {
    const { data } = await call('/me/first-password', { method: 'PUT', body: { password } })
    disk.write('owner', data.me)
    set({ me: data.me })
    void sync(true)
  }
  /** Proves that it is still the same person. Nothing else changes, and it never needs a code. */
  const confirm = (password) => call('/auth/confirm', { method: 'POST', body: { password } })
  /** This signs out every device, so this one signs in again with the new password. */
  const changePassword = (password, currentPassword) =>
    alone(async () => {
      const { email } = state.me
      await call('/me/password', { method: 'PUT', body: { password, currentPassword } })
      if (!(await signIn(email, password))) return
      leave()
      throw problem('Your password is changed. Sign in with the new one.')
    })

  /**
   * Deletes the account. Gives back what the next step needs when that also takes a `code`, and the first time sends one.
   * Afterwards nothing of it is left on this device, not even the address for the next time.
   */
  async function closeAccount(password, code) {
    // For 30 days it can come back, and then with everything that was changed here.
    await sync()
    if (state.waiting.length) throw problem('No connection. Check your internet and try again.')
    return alone(async () => {
      const { data } = await call('/me', { method: 'DELETE', body: { password, ...(code ? { code } : {}) } })
      if (data.step) return data
      queue.remove(place('waiting'))
      disk.remove('owner')
      leave(data.erasedOn)
    })
  }

  // ---- Changing the ledger

  /**
   * Makes a change here and sends it when it can. Gives back its key, or nothing if this device is full. `undone`
   * is called if the server refuses it, or when it is undone.
   */
  function save(command, next, message = '', undone) {
    const news = state.db ? { changes: changesBetween(state.db, next) } : { ledger: next }
    const item = { key: uid(), command, news, message }
    const waiting = [...state.waiting, item]
    if (!keepWaiting(waiting)) return ''
    if (undone) takenBack.set(item.key, undone)
    set({ waiting, db: next, problem: '' })
    void sync()
    return item.key
  }
  /** Takes back the last change. With the ledger from `after` and `before` it, this shows at once. */
  function undo(key, after, before) {
    tellTakenBack(key)
    const last = state.waiting.at(-1)
    if (last?.key === key && last.revision === undefined) return drop(last)
    save(['/operations/' + key + '/undo', {}], before && state.db === after ? before : state.db)
  }
  function changePrefs(change) {
    prefsToSend = { ...prefsToSend, ...change }
    set({ prefs: { ...state.prefs, ...change } })
    keep()
    void sync()
  }
  /** Puts another ledger in the place of this one. Too much to wait in a list, so it needs a connection. */
  async function restore(ledger) {
    await sync()
    if (state.waiting.length) throw problem('No connection. Check your internet and try again.')
    return alone(async () => {
      const at = { 'If-Match': `"${held.revision}"` }
      const staged = await call('/imports/validate', { method: 'POST', body: { ledger }, headers: at, seconds: 300 })
      const key = uid()
      const headers = { ...at, 'Idempotency-Key': key }
      const path = '/imports/' + staged.data.importId + '/commit'
      const answer = await call(path, { method: 'POST', body: { confirmed: true }, headers, seconds: 60 })
      receive(answer)
      set({ db: together(), revision: held.revision, loaded: true, problem: '' })
      return answer.meta.operation ? key : ''
    })
  }

  const last = owner ?? disk.read('owner')
  if (token && last) load(last)

  return {
    get: () => state,
    subscribe(listener) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    /** Who signed in last, to fill in the address next time. */
    lastEmail: () => disk.read('owner')?.email ?? '',
    call,
    /** For everything around the ledger: who this is, and the people the super admin sees. */
    update(change) {
      set(change)
      if (change.me) keep()
    },
    sync,
    /** Asks what is new. Under an open sheet nothing moves, so asking then only notices when access has ended. */
    look(still) {
      if (!still) return sync(true)
      // Without a ledger there is only the sign-in itself to ask about.
      return call(held.db ? '/ledger/changes?since=' + held.mark : '/auth/session').catch(() => {})
    },
    /** Before the app goes to the background, where it may be closed at any time. */
    flush: () => void (writing && flush()),
    signIn,
    enterCode,
    enter,
    sendCodeAgain: door.sendCodeAgain,
    confirm,
    resetPassword: async (...words) => void (await door.resetPassword(...words)),
    begin,
    signOut,
    startAgain,
    choosePassword,
    changePassword,
    closeAccount,
    loadPeople,
    save,
    undo,
    changePrefs,
    restore,
  }
}

/** Some things need a password that was typed a moment ago. `confirm` asks for it, and then this tries again. */
export async function withPassword(task, confirm) {
  try {
    return await task()
  } catch (error) {
    if (error.code !== 'REAUTH') throw error
    if (!(await confirm())) throw problem('Nothing was changed. This needs your password.')
    return task()
  }
}

/** The assistant asks through this, with the methods that useAssistant.js expects. */
export function httpFor(account) {
  const send = (path, { signal, timeout, params } = {}, options = {}) =>
    account.call(path + (params ? '?' + new URLSearchParams(params) : ''), {
      ...options,
      signal,
      ...(timeout ? { seconds: timeout / 1000 } : {}),
    })
  return {
    get: (path, options) => send(path, options),
    async post(path, body, options) {
      // The server works out the answer, so it first has to know every change that was made on this device.
      if (path === '/assistant/turns' && account.get().waiting.length) {
        await account.sync()
        if (account.get().waiting.length) throw problem('No connection. Check your internet and try again.')
      }
      return send(path, options, { method: 'POST', body })
    },
    patch: (path, body, options) => send(path, options, { method: 'PATCH', body }),
    put: (path, body, options) => send(path, options, { method: 'PUT', body }),
    delete: (path, options) => send(path, options, { method: 'DELETE' }),
  }
}
