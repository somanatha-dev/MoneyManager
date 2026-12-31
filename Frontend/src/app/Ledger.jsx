import {
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { flushSync } from 'react-dom'
import { chatView, useAssist } from '../features/assistant/useAssist.jsx'
import { useAssistant } from '../features/assistant/useAssistant.js'
import { withPassword } from '../domain/account.js'
import { salaryIsDue } from '../domain/allowance.js'
import { apply } from '../domain/apply.js'
import { unpaid } from '../domain/bills.js'
import { startCommand } from '../domain/commands.js'
import { placeOf } from '../domain/filters.js'
import { isAdmin } from '../domain/people.js'
import {
  datePart,
  dayOf,
  dueReview,
  earlier,
  effective,
  formatAmount,
  fresh,
  lastDay,
  summary,
} from '../domain/model.js'
import { isPreferences, migrateLedger, readLocal, writeLocal } from '../domain/storage.js'
import { accountsOf } from './accounts.js'
import { homeDefaults, initialFilters, pageFrom } from './context.js'
import { useClock, useNews, useShortcuts, useSteady, useToast } from './hooks.js'
import { serverTime } from './http.js'
import { account, assistantHttp, shown } from './session.js'
import { Shell } from './Shell.jsx'
import { applyTheme, endReveal, revealTheme } from './theme.js'

// These change saved figures, so they never open while amounts are hidden.
const protectedDialogs = ['salary', 'budget', 'opening', 'setup', 'payment', 'editBill', 'resume', 'begin']
// These work before an account has a ledger. Everything else first asks for the starting numbers.
const needsNothing = [
  ...['begin', 'backup', 'confirm', 'confirmEmail', 'custom', 'devices', 'me', 'password', 'reveal'],
  ...['invite', 'person', 'personDetails', 'personPassword', 'removePerson', 'history'],
  ...['leave', 'newAddress', 'privacy', 'recoveryCodes', 'reports', 'report'],
]
const notSaved = 'Could not save. What you typed is still here. This browser’s storage is full or switched off.'
/** The chat has an address of its own, with the id of the chat that is open: #Ask/65f0… */
const chatIn = (hash) => /^#Ask(?:\/([0-9a-f]{24}))?$/.exec(hash)
const pageOf = (name) => (name === 'Ask' ? 'Ask' : pageFrom(name))
const count = (n) => (n === 1 ? '1 change' : n + ' changes')

/** The app of whoever is signed in: their ledger, and which page and sheets are open. */
export function Ledger() {
  const online = useSyncExternalStore(account.subscribe, shown)
  const now = useClock()
  const today = now.slice(0, 10)
  const [blank] = useState(() => migrateLedger(fresh(today)))
  const { me, offline, waiting, problem: refused } = online
  const started = !!online.db
  const db = online.db ?? blank
  const reminderKey = 'reminders.' + me.id

  /** The theme and hidden amounts belong to this browser. The Home page follows the account. */
  const [kept] = useState(() => readLocal('preferences', {}, isPreferences))
  const [device, setDevice] = useState(() => ({
    theme: kept.value.theme || 'light',
    hidden: !!kept.value.hidden,
  }))
  const prefs = useMemo(() => ({ ...homeDefaults, ...online.prefs, ...device }), [online.prefs, device])
  const [page, setPage] = useState(() => (chatIn(location.hash) ? 'Ask' : pageFrom(location.hash.slice(1))))
  /** Pages that were open before. They are still there, exactly as they were left. */
  const [seen, setSeen] = useState([])
  const [cursor, setCursor] = useState(null)
  const [reportFrom, setReportFrom] = useState(null)
  const [filters, setFilters] = useState(initialFilters)
  const [stack, setStack] = useState(() => (started ? [] : [{ kind: 'begin' }]))
  const [error, setError] = useState('')
  const [reminders, setReminders] = useState(
    () => readLocal(reminderKey, {}, (value) => !!value && typeof value === 'object').value
  )

  const date = cursor || today
  const month = datePart(date)
  const data = useMemo(() => summary(db, month + '-01', earlier(today, lastDay(month))), [db, month, today])
  const items = useMemo(() => unpaid(db, today), [db, today])
  const rate = useMemo(() => effective(db.rates, month), [db, month])
  const payDate = dayOf(month, rate.payday || 1)
  const salaryDue = salaryIsDue(db, month, today)
  const current = stack.at(-1)
  const [toast, setToast] = useToast(!!current)

  /** Says what went wrong: in the open sheet, or else in a message and at the top of the page. */
  function warn(failure) {
    setError(failure.message)
    if (!current) setToast({ message: failure.message, problem: true })
    return false
  }
  const {
    info,
    on,
    active,
    thread,
    chats: threads,
    busy,
    ...talk
  } = useAssistant({
    http: assistantHttp,
    who: me.id,
    ready: started,
    online: !offline,
    closed: prefs.hidden,
    report: setError,
  })
  const chats = useSteady(talk)
  useNews(() => account.look(started && !!current))
  /** Where the chat was opened from, and whether there is a page to go back to. */
  const [origin, setOrigin] = useState({ moved: false, y: 0 })
  const allowed = (view) => (view === 'People' && !isAdmin(me) ? 'Profile' : view)

  function selectDay(day) {
    setCursor(day === today ? null : day)
  }

  function goMonth(value) {
    if (value && value <= datePart(today)) selectDay(earlier(today, lastDay(value)))
  }

  function navigate(view, source = null) {
    view = allowed(view)
    if (view === page) return close(99)
    if (view === 'Reports') setReportFrom(source)
    // Opened from a sheet, the new page takes the sheet's place, so that Back leads to the page below it.
    history[stack.length ? 'replaceState' : 'pushState']({ page: view, depth: 0 }, '', '#' + view)
    setOrigin({ moved: true, y: window.scrollY })
    setStack([])
    show(view)
    window.scrollTo({ top: 0 })
  }
  function show(view) {
    setSeen((pages) => (pages.includes(page) ? pages : [...pages, page]))
    setPage(view)
  }
  /** Opens Activity with these filters, in the month they are about. */
  function showEntries(wanted) {
    const place = placeOf(wanted, today)
    setFilters(place.filters)
    if (place.month) goMonth(place.month)
    navigate('Activity')
  }
  /** Opens the chat, with a question to answer or with what is on the screen as its subject. */
  function ask(question = '', scope) {
    if (question || scope) chats.create(question, scope)
    navigate('Ask')
  }
  function leaveChat() {
    if (origin.moved) history.back()
    else navigate('Home')
  }

  // Rapid changes always build on the newest preferences, even while a theme is being revealed.
  const newest = useRef(device)
  function changePrefs({ theme, hidden, ...home }) {
    if (Object.keys(home).length) account.changePrefs(home)
    if (theme === undefined && hidden === undefined) return
    const next = { theme: theme ?? newest.current.theme, hidden: hidden ?? newest.current.hidden }
    const recolour = next.theme !== newest.current.theme
    newest.current = next
    const commit = () => setDevice(newest.current)
    if (recolour) revealTheme(() => flushSync(commit))
    else {
      endReveal()
      commit()
    }
    try {
      if (kept.error) throw Error()
      writeLocal('preferences', { ...next, version: 2 })
    } catch {
      setError('Preferences will last for this session. Browser storage is unavailable.')
    }
  }
  const toggleTheme = () => changePrefs({ theme: newest.current.theme === 'dark' ? 'light' : 'dark' })

  function open(kind, options = {}) {
    setError('')
    if (!started && !needsNothing.includes(kind)) kind = 'begin'
    const dialog = { kind, ...options }
    const reveals =
      protectedDialogs.includes(kind) ||
      (kind === 'entry' && (options.id || options.type === 'salary')) ||
      // Names of chats, goals and prepared changes all repeat amounts.
      (kind === 'assist' && options.view !== 'settings')
    history.pushState({ page, depth: stack.length + 1, sheet: kind }, '')
    setStack((items) => [...items, prefs.hidden && reveals ? { kind: 'reveal', next: dialog } : dialog])
  }

  function close(count = 1) {
    const n = Math.min(stack.length, Number.isInteger(count) ? count : 1)
    if (n && history.state?.depth >= n) history.go(-n)
    setStack((list) => list.slice(0, -n))
  }

  const onPop = useEffectEvent((event) => {
    const next = pageOf(event.state?.page)
    if (next !== page) show(next)
    setStack((list) => list.slice(0, event.state?.depth || 0))
    const [, id] = chatIn(location.hash) || []
    if (next === 'Ask' && id && active) chats.select(id)
    if (page === 'Ask' && next !== 'Ask') requestAnimationFrame(() => window.scrollTo(0, origin.y))
  })
  useEffect(() => {
    const chat = chatIn(location.hash)
    history.replaceState({ page: chat ? 'Ask' : pageFrom(location.hash.slice(1)), depth: 0 }, '')
    const pop = (event) => onPop(event)
    window.addEventListener('popstate', pop)
    return () => window.removeEventListener('popstate', pop)
  }, [])
  // Keeps the address on the chat that is open, so that a reload or a bookmark finds it again.
  const { conversation } = thread
  const named = useRef(null)
  useEffect(() => {
    if (page !== 'Ask' || !chatIn(location.hash)) return
    // Right after a reload no chat is open yet. The address still says which one to open.
    if (!conversation && !named.current) return
    named.current = conversation
    const address = '#Ask' + (conversation ? '/' + conversation : '')
    if (location.hash !== address) history.replaceState(history.state, '', address)
  }, [page, conversation])
  const openChatInAddress = useEffectEvent(() => {
    const [, id] = chatIn(location.hash) || []
    if (id && page === 'Ask') chats.select(id)
  })
  useEffect(() => {
    if (!active) return
    const timer = setTimeout(() => openChatInAddress(), 0)
    return () => clearTimeout(timer)
  }, [active])

  /** Opens a sheet that asks for the password, and waits for the answer. */
  const confirm = () => new Promise((done) => open('confirm', { done }))
  function reveal(next) {
    changePrefs({ hidden: false })
    setStack((items) => [...items.slice(0, -1), next])
  }

  // ---- Changing the ledger

  // A second quick tap still holds the ledger that the first one already replaced.
  const replaced = useRef(null)
  useEffect(() => {
    replaced.current = null
  }, [db])
  /**
   * Changes the ledger. It shows at once, and is sent in the background. `command` is the change as the server is
   * told it, and `next` the ledger after it, if that is known already. `undone` is told when it was taken back.
   */
  function save(next, message, command, undone) {
    if (replaced.current === db) return false
    if (!started) {
      open('begin')
      return false
    }
    try {
      next ??= apply(db, command, today)
    } catch (failure) {
      return warn(failure)
    }
    const key = account.save(command, next, message, undone)
    if (!key) return warn({ message: notSaved })
    replaced.current = db
    setError('')
    setToast(message ? { message, undo: () => undo(key, next, db) } : null)
    return true
  }
  function undo(key, after, before) {
    account.undo(key, after, before)
    setToast({ message: 'Change undone.' })
  }
  /** Puts the ledger of a backup in the place of this one. Throws what went wrong. */
  async function restore(next, message = 'Restored from your file.') {
    const key = await withPassword(() => account.restore(next), steady.confirm)
    setError('')
    setToast({ message, undo: key ? () => undo(key) : undefined })
    // The chat that is open was about the old entries.
    chats.reset()
  }
  /** The first ledger of an account. */
  function start(next) {
    const ledger = migrateLedger(next)
    if (account.save(startCommand(ledger), ledger)) close(99)
    else setError(notSaved)
  }

  // A change that the server refused is taken back, long after its sheet has closed.
  const tell = useEffectEvent((message) => setToast({ message, problem: true }))
  useEffect(() => {
    if (!refused) return
    const timer = setTimeout(() => tell(refused), 0)
    return () => clearTimeout(timer)
  }, [refused])

  // ---- The nightly review

  function storeReminders(next) {
    setReminders(next)
    try {
      writeLocal(reminderKey, next)
    } catch {
      setError('The reminder state could not be saved in this browser.')
    }
  }
  function snooze(day) {
    storeReminders({ ...reminders, snooze: { date: day, until: serverTime() + 900000 } })
    setToast({ message: 'I’ll ask again in 15 minutes.' })
    close()
  }
  const checkReminder = useEffectEvent(() => {
    // The review would cover the chat in the middle of a question. It comes when the chat is left.
    if (current || page === 'Ask' || !started) return
    const day = dueReview(db, now, reminders, serverTime())
    if (!day) return
    open('review', { date: day })
    storeReminders({ sent: [...new Set([...(reminders.sent || []).slice(-14), day])], snooze: null })
  })
  useEffect(() => {
    const timer = setTimeout(() => checkReminder(), 0)
    return () => clearTimeout(timer)
  }, [now, current, db, page])
  useLayoutEffect(() => applyTheme(prefs.theme), [prefs.theme])

  const add = (options) => open('entry', { date: page === 'Activity' ? date : today, ...options })
  useShortcuts(
    {
      add: () => add(),
      search: () => open('search'),
      hide: () => changePrefs({ hidden: !prefs.hidden }),
      theme: toggleTheme,
    },
    !!current
  )

  const steady = useSteady({
    ...{ add, ask, start, open, close, confirm, reveal, save, restore, warn, leaveChat, snooze },
    ...{ changePrefs, toggleTheme, goMonth, selectDay, navigate, showEntries },
  })
  const { me: owner, people } = online
  const accounts = useMemo(() => accountsOf({ me: owner, people }, steady), [owner, people, steady])
  const { revision } = online
  const assist = useAssist({ info, active, chats, db, today, revision, steady })
  const fmt = useCallback((value, credit) => formatAmount(value, prefs.hidden, credit), [prefs.hidden])
  const time = now.slice(11, 16)
  const context = useMemo(
    () => ({
      ...steady,
      ...{ assist, db, data, items, month, date, today, time, prefs, filters, reportFrom, error },
      ...{ rate, payDate, salaryDue, accounts, started, fmt, setFilters, setToast },
      ask: active ? steady.ask : null,
    }),
    [
      steady, assist, db, data, items, month, date, today, time, prefs, filters, reportFrom, error, rate, payDate,
      salaryDue, accounts, started, fmt, setToast, active,
    ] // prettier-ignore
  )
  const whole = { ...chats, info, on, active, thread, chats: threads, busy }
  const chat =
    page === 'Ask' || current?.kind === 'assist' ? { chats: whole, view: chatView(whole, assist, context) } : null
  const masked = prefs.hidden ? refused.replace(/₹[\d,.]+/g, '••••') : refused
  const connection = waiting.length
    ? `Not connected. ${count(waiting.length)} will be sent as soon as possible. Keep this tab open.`
    : 'Not connected. These are your figures from a moment ago.'
  return (
    <Shell
      {...{ context, chat, seen, stack, toast }}
      page={allowed(page)}
      warning={error || masked || kept.error}
      notice={offline ? connection : ''}
    />
  )
}
