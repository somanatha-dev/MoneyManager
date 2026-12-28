import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { homeDefaults, initialFilters, pageFrom } from './context.js'
import { useAccounts, useShortcuts, useToast } from './hooks.js'
import { useOnline } from './useOnline.js'
import { startCommand } from '../domain/commands.js'
import { Shell } from './Shell.jsx'
import { applyTheme, endReveal, revealTheme } from './theme.js'
import { demoBills, unpaid } from '../domain/bills.js'
import {
  clock,
  datePart,
  dayOf,
  demoDate,
  dueReview,
  earlier,
  effective,
  formatAmount,
  fresh,
  lastDay,
  sample,
  summary,
} from '../domain/model.js'
import { isLedger, isPreferences, migrateLedger, migratePrefs, readLocal, writeLocal } from '../domain/storage.js'

// These change saved figures, so they never open while amounts are hidden.
const protectedDialogs = ['salary', 'budget', 'opening', 'setup', 'payment', 'editBill', 'resume', 'begin']
const preferenceDefaults = { theme: 'light', hidden: false, ...homeDefaults }
const demoLedger = () => migrateLedger({ ...sample(), bills: demoBills() })

function loadLedger(profile, real) {
  const result = readLocal(profile, null, isLedger)
  if (result.value) return { ...result, value: migrateLedger(result.value) }
  const blank = profile === 'demo' && !result.error ? demoLedger() : migrateLedger(fresh(real))
  return { ...result, value: blank }
}

// The one place that holds the ledger, preferences, open dialogs and history.
export function Ledger({ openChat, remote }) {
  const hostedDemo = document.documentElement.dataset.server === 'demo'
  const reminderKey = remote ? 'reminders.' + remote.me.id : 'reminders'
  const [initial] = useState(() => {
    if (remote)
      return {
        profile: 'personal',
        ledger: { value: remote.db || migrateLedger(fresh(clock(Date.now() + remote.offset).slice(0, 10))) },
      }
    if (hostedDemo) return { profile: 'demo', ledger: loadLedger('demo') }
    const workspace = readLocal('workspace', 'demo', (value) => value === 'demo' || value === 'personal')
    return {
      profile: workspace.value,
      workspaceError: workspace.error,
      ledger: loadLedger(workspace.value, clock().slice(0, 10)),
    }
  })
  const latestSaved = useRef(null)
  const [profile, setProfile] = useState(initial.profile)
  const [db, setDb] = useState(initial.ledger.value)
  const [blocked, setBlocked] = useState(initial.ledger.error)
  const [personal, setPersonal] = useState(() => (remote || hostedDemo ? {} : readLocal('personal', null, isLedger)))
  const [prefState] = useState(() => readLocal('preferences', {}, isPreferences))
  const [prefs, setPrefs] = useState(() =>
    migratePrefs({ ...preferenceDefaults, ...prefState.value, ...remote?.preferences })
  )
  const [timestamp, tick] = useState(Date.now)
  const [page, setPage] = useState(() => pageFrom(location.hash.slice(1)))
  const [cursor, setCursor] = useState(null)
  const [reportFrom, setReportFrom] = useState(null)
  const [filters, setFilters] = useState(initialFilters)
  const [stack, setStack] = useState(() => (remote && !remote.db ? [{ kind: 'begin' }] : []))
  const [error, setError] = useState('')
  const [reminderState, setReminderState] = useState(
    () => readLocal(reminderKey, {}, (value) => !!value && typeof value === 'object').value
  )
  const sampleAccounts = useAccounts(!remote)

  const now = clock(timestamp + (remote?.offset || 0))
  const real = now.slice(0, 10)
  const demo = profile === 'demo'
  const today = demo ? demoDate : real
  const date = cursor || today
  const month = datePart(date)
  const data = summary(db, month + '-01', earlier(today, lastDay(month)))
  const rate = effective(db.rates, month)
  const payDate = dayOf(month, rate.payday || 1)
  const salaryDue = Boolean(db.included !== month && rate.salary && !data.salary && payDate <= today)
  const current = stack.at(-1)
  const [toast, setToast] = useToast(!!current)

  const online = useOnline(remote, setDb, setToast, setError, !!current)
  const accounts = remote ? online.accounts : sampleAccounts
  const allowed = (view) => (view === 'People' && accounts.me.role !== 'Admin' ? 'Profile' : view)

  function selectDay(day) {
    setCursor(day === today ? null : day)
  }

  function goMonth(value) {
    if (value && value <= datePart(today)) selectDay(earlier(today, lastDay(value)))
  }

  function navigate(view, source = null) {
    view = allowed(view)
    if (view === page) return
    if (view === 'Reports') setReportFrom(source)
    history.pushState({ page: view, depth: 0 }, '', '#' + view)
    setPage(view)
    window.scrollTo({ top: 0 })
  }

  // Rapid changes always build on the newest preferences, even while a theme is being revealed.
  const latestPrefs = useRef(prefs)
  async function changePrefs(change) {
    if (remote && 'chart' in change && !(await online.preferences(change))) return false
    const next = { ...latestPrefs.current, ...change }
    const recolour = next.theme !== latestPrefs.current.theme
    latestPrefs.current = next
    const commit = () => setPrefs(latestPrefs.current)
    if (recolour) revealTheme(() => flushSync(commit))
    else {
      if ('hidden' in change) endReveal()
      commit()
    }
    try {
      if (prefState.error) throw Error()
      if (remote) {
        const device = readLocal('preferences', {}, isPreferences).value
        writeLocal('preferences', { ...device, theme: next.theme, hidden: next.hidden })
      } else writeLocal('preferences', next)
    } catch {
      setError('Preferences will last for this session. Browser storage is unavailable.')
    }
    return true
  }
  function toggleTheme() {
    changePrefs({ theme: latestPrefs.current.theme === 'dark' ? 'light' : 'dark' })
  }

  function open(kind, options = {}) {
    setError('')
    const dialog = { kind, ...options }
    const reveals = protectedDialogs.includes(kind) || (kind === 'entry' && (options.id || options.type === 'salary'))
    history.pushState({ page, depth: stack.length + 1 }, '')
    setStack((items) => [...items, prefs.hidden && reveals ? { kind: 'reveal', next: dialog } : dialog])
  }

  function close(count = 1) {
    if (remote && stack.length === 1 && current?.kind === 'begin' && !online.started) {
      location.replace('/demo')
      return
    }
    const n = Math.min(stack.length, Number.isInteger(count) ? count : 1)
    if (n && history.state?.depth >= n) history.go(-n)
    setStack((list) => list.slice(0, -n))
  }

  useEffect(() => {
    history.replaceState({ page: pageFrom(location.hash.slice(1)), depth: 0 }, '')
    function pop(event) {
      setPage(pageFrom(event.state?.page))
      setStack((list) => list.slice(0, event.state?.depth || 0))
    }
    window.addEventListener('popstate', pop)
    return () => window.removeEventListener('popstate', pop)
  }, [])

  async function start(next) {
    if (remote) {
      if (await online.save(startCommand(next))) setStack([])
      return
    }
    const stored = readLocal('personal', null, isLedger)
    if (stored.error || stored.value) {
      setPersonal(stored)
      setError(stored.error || 'A ledger already exists. Close setup and open your ledger.')
      return
    }
    try {
      writeLocal('personal', migrateLedger(next))
      setPersonal({ value: next })
    } catch {
      setError('Could not save. Your draft is still here. Check browser storage and retry.')
      return
    }
    switchProfile('personal')
  }
  function begin() {
    if (hostedDemo) return location.assign('/')
    if (personal.value || personal.error) switchProfile('personal')
    else open('begin')
  }
  function reveal(next) {
    changePrefs({ hidden: false })
    setStack((items) => [...items.slice(0, -1), next])
  }

  function switchProfile(next) {
    if (remote || hostedDemo) return location.assign(next === 'demo' ? '/demo' : '/')
    if (profile === next) return close()
    const ledger = loadLedger(next, real)
    try {
      writeLocal('workspace', next)
    } catch {
      setError('Browser storage is unavailable. Try switching workspaces again when it is enabled.')
      return
    }
    history.replaceState({ page: 'Home', depth: 0 }, '', '#Home')
    latestSaved.current = null
    setProfile(next)
    setDb(ledger.value)
    setPersonal(readLocal('personal', null, isLedger))
    setBlocked(ledger.error)
    setError('')
    setToast(null)
    setCursor(null)
    setPage('Home')
    setFilters(initialFilters)
    setStack([])
    window.scrollTo({ top: 0 })
  }

  function save(next, message = '', intent = true) {
    if (remote) return online.save(intent, message)
    const undoable = intent !== false
    if (blocked) {
      setError(blocked)
      return false
    }
    try {
      if (latestSaved.current === db) return false
      const latest = readLocal(profile, null, isLedger)
      if (latest.error) throw new Error(latest.error)
      if (latest.value && JSON.stringify(migrateLedger(latest.value)) !== JSON.stringify(db)) {
        setDb(migrateLedger(latest.value))
        setToast(null)
        setError('This workspace changed in another tab. Check your draft and try saving again.')
        return false
      }
      if (!isLedger(next)) throw Error('Invalid ledger')
      writeLocal(profile, next)
      latestSaved.current = db
    } catch {
      setError('Could not save. Your draft is still here. Enable browser storage or free up space, then retry.')
      return false
    }
    setDb(next)
    setError('')
    setToast(message ? { message, previous: undoable ? db : null } : null)
    return true
  }

  function storeReminder(next) {
    setReminderState(next)
    try {
      writeLocal(reminderKey, next)
    } catch {
      setError('The reminder state could not be saved in this browser.')
    }
  }

  function snooze(day) {
    storeReminder({
      ...reminderState,
      snooze: { date: day, until: Date.now() + 900000, workspace: profile },
    })
    setToast({ message: 'I’ll ask again in 15 minutes.' })
    close()
  }

  const checkReminder = useEffectEvent(() => {
    if (current || accounts.signedOut) return
    const snoozed = reminderState.snooze?.workspace === profile ? reminderState.snooze : null
    const again = snoozed && timestamp >= snoozed.until && !db.reviewed[snoozed.date]
    const day = demo ? again && snoozed.date : dueReview(db, now, { ...reminderState, snooze: snoozed }, timestamp)
    if (!day) return
    open('review', { date: day })
    storeReminder({
      sent: demo ? reminderState.sent : [...new Set([...(reminderState.sent || []).slice(-14), day])],
      snooze: snoozed ? null : reminderState.snooze,
    })
  })

  useEffect(() => {
    const refresh = () => tick(Date.now())
    const timer = setInterval(refresh, 15000)
    window.addEventListener('focus', refresh)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', refresh)
    }
  }, [])
  useEffect(() => {
    const timer = setTimeout(() => checkReminder(), 0)
    return () => clearTimeout(timer)
  }, [timestamp, current, db, demo])
  useLayoutEffect(() => applyTheme(prefs.theme), [prefs.theme])

  const add = (options) => open('entry', { date: page === 'Activity' ? date : today, ...options })
  useShortcuts(
    {
      add: () => add(),
      search: () => open('search'),
      hide: () => changePrefs({ hidden: !prefs.hidden }),
      theme: toggleTheme,
    },
    !!current || accounts.signedOut
  )

  const context = {
    page: allowed(page),
    online: remote ? online : null,
    db,
    data,
    items: unpaid(db, today),
    month,
    date,
    today,
    real,
    now,
    // The demo day is fixed, so its clock is too.
    time: demo ? '21:30' : now.slice(11, 16),
    demo,
    prefs,
    filters,
    reportFrom,
    error,
    rate,
    payDate,
    salaryDue,
    accounts,
    toast,
    hasLedger: online.started || !!personal.value || !!personal.error,
    fmt: (value, credit) => formatAmount(value, prefs.hidden, credit),
    // Assistance exists only as a sample preview, so the personal workspace does not offer it.
    ask: demo ? openChat : null,
    add,
    begin,
    start,
    open,
    close,
    reveal,
    save,
    resetDemo: () => save(demoLedger(), 'The demo is back to its first day.'),
    changePrefs,
    toggleTheme,
    switchProfile,
    goMonth,
    selectDay,
    navigate,
    setFilters,
    setToast,
    snooze,
  }

  return (
    <Shell
      context={context}
      stack={stack}
      workspace={profile}
      warning={error || blocked || prefState.error || initial.workspaceError}
    />
  )
}
