import { lazy, Suspense, useState, useEffect, useEffectEvent, useLayoutEffect, useRef } from 'react'
import { flushSync } from 'react-dom'
import { Popup } from './Popup.jsx'
import { AppContext, homeDefaults, initialFilters } from './context.js'
import { applyTheme, crossfadeTheme, endCrossfade } from './theme.js'
import { IconButton, MonthControl } from '../components/controls.jsx'
import { FormError } from '../components/fields.jsx'
import { BrandMark, Icon } from '../components/icons.jsx'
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
  label,
  lastDay,
  sample,
  summary,
  twelve,
} from '../domain/model.js'
import {
  isLedger,
  isPreferences,
  migrateLedger,
  migratePrefs,
  readLocal,
  writeLocal,
} from '../domain/storage.js'
import { Activity } from '../features/activity/Activity.jsx'
import { Bills } from '../features/bills/Bills.jsx'
import { Home } from '../features/home/Home.jsx'
import { Plan } from '../features/plan/Plan.jsx'
import { Reports } from '../features/reports/Reports.jsx'

const nav = [
  ['Home', 'home'],
  ['Activity', 'activity'],
  ['Plan', 'wallet'],
  ['Reports', 'bars'],
]

const protectedDialogs = [
  'salary',
  'budget',
  'opening',
  'setup',
  'payment',
  'editBill',
  'invoice',
  'begin',
]

const preferenceDefaults = { theme: 'light', hidden: false, ...homeDefaults }

const descriptions = {
  Activity: 'Review your days and find any entry.',
  Plan: 'Manage salary, spending limits and commitments.',
  Reports: 'See what changed and trace every total to its entries.',
}

function loadLedger(profile, real) {
  const blank = profile === 'demo' ? { ...sample(), bills: demoBills() } : fresh(real)
  const result = readLocal(profile, null, isLedger)
  return { ...result, value: migrateLedger(result.value || (result.error ? fresh(real) : blank)) }
}

const SamplePreview = lazy(() => import('../features/preview/Preview.jsx'))
const inPreview = () => /^#Preview(?:\/|$)/.test(location.hash)

export default function App() {
  const [preview, setPreview] = useState(inPreview)
  useEffect(() => {
    const follow = () => setPreview(inPreview())
    window.addEventListener('hashchange', follow)
    return () => window.removeEventListener('hashchange', follow)
  }, [])
  if (preview) return (
    <Suspense fallback={<p role="status">Opening sample data…</p>}>
      <SamplePreview Shell={Shell} />
    </Suspense>
  )
  return <Ledger />
}

function Ledger() {
  const [initial] = useState(() => {
    const real = clock().slice(0, 10)
    const workspace = readLocal('workspace', 'demo', (value) => value === 'demo' || value === 'personal')
    const profile = workspace.value
    return { profile, workspaceError: workspace.error, ledger: loadLedger(profile, real) }
  })
  const latestSaved = useRef(null)
  const [profile, setProfile] = useState(initial.profile)
  const [db, setDb] = useState(initial.ledger.value)
  const [blocked, setBlocked] = useState(initial.ledger.error)
  const [personal, setPersonal] = useState(() => readLocal('personal', null, isLedger))
  const [prefState] = useState(() => readLocal('preferences', {}, isPreferences))
  const [prefs, setPrefs] = useState(() =>
    migratePrefs({
      ...preferenceDefaults,
      ...prefState.value,
    })
  )
  const [timestamp, tick] = useState(Date.now)
  const [page, setPage] = useState(
    () =>
      ['Home', 'Activity', 'Plan', 'Reports', 'Bills'].find((n) => location.hash === '#' + n) || 'Home'
  )
  const [cursor, setCursor] = useState(null)
  const [mode, setMode] = useState(prefs.chart)
  const [reportFromHome, fromHome] = useState(false)
  const [report, setReport] = useState('Spending')
  const [filters, setFilters] = useState(initialFilters)
  const [stack, setStack] = useState([])
  const [toast, setToast] = useState(null)
  const [error, setError] = useState('')
  const [reminderState, setReminderState] = useState(
    () => readLocal('reminders', {}, (value) => !!value && typeof value === 'object').value
  )

  const now = clock(timestamp)
  const real = now.slice(0, 10)
  const demo = profile === 'demo'
  const today = demo ? demoDate : real
  const date = cursor || today
  const month = datePart(date)
  const data = summary(db, month + '-01', earlier(today, lastDay(month)))
  const rate = effective(db.rates, month)
  const payDate = dayOf(month, rate.payday || 1)
  const items = unpaid(db, today)
  const salaryDue = Boolean(db.included !== month && rate.salary && !data.salary && payDate <= today)
  const current = stack.at(-1)
  const fmt = (value, credit) => formatAmount(value, prefs.hidden, credit)

  function selectDay(day) {
    setCursor(day === today ? null : day)
  }

  function goMonth(value) {
    if (value && value <= datePart(today)) selectDay(earlier(today, lastDay(value)))
  }

  function navigate(view) {
    if (view === page) return
    if (view === 'Reports') {
      fromHome(false)
      setReport('Spending')
    }
    history.pushState({ page: view, depth: 0 }, '', '#' + view)
    setPage(view)
    window.scrollTo({ top: 0 })
  }

  function showReport(view) {
    fromHome(true)
    history.pushState({ page: 'Reports', depth: 0 }, '', '#Reports')
    setReport(view === 'Pace' ? 'Spending' : view === 'Priority' ? 'Priorities' : view)
    setPage('Reports')
    window.scrollTo({ top: 0 })
  }

  // Rapid changes always build on the newest preferences, even while a theme crossfade is starting.
  const latestPrefs = useRef(prefs)
  function changePrefs(change) {
    const next = { ...latestPrefs.current, ...change }
    const recolour = next.theme !== latestPrefs.current.theme
    latestPrefs.current = next
    const commit = () => setPrefs(latestPrefs.current)
    if (recolour) crossfadeTheme(() => flushSync(commit))
    else {
      // A crossfade holds a picture of the old screen. Drop it before amounts are masked.
      if ('hidden' in change) endCrossfade()
      commit()
    }
    try {
      if (prefState.error) throw Error()
      writeLocal('preferences', next)
    } catch {
      setError('Preferences will last for this session. Browser storage is unavailable.')
    }
  }
  function toggleTheme() {
    changePrefs({ theme: latestPrefs.current.theme === 'dark' ? 'light' : 'dark' })
  }

  function open(kind, options = {}) {
    setError('')
    const dialog = { kind, ...options }
    const item =
      prefs.hidden &&
      (protectedDialogs.includes(kind) ||
        (kind === 'entry' && (options.id || options.type === 'salary')))
        ? { kind: 'reveal', next: dialog }
        : dialog
    history.pushState({ page, depth: stack.length + 1 }, '')
    setStack((items) => [...items, item])
  }

  function close(count = 1) {
    const n = Math.min(stack.length, Number.isInteger(count) ? count : 1)
    if (n && history.state?.depth >= n) history.go(-n)
    setStack((list) => list.slice(0, -n))
  }
  useEffect(() => {
    history.replaceState({ page: location.hash.slice(1) || 'Home', depth: 0 }, '')
    function pop(event) {
      setPage(
        ['Home', 'Activity', 'Plan', 'Reports', 'Bills'].find((n) => n === event.state?.page) || 'Home'
      )
      setStack((list) => list.slice(0, event.state?.depth || 0))
    }
    window.addEventListener('popstate', pop)
    return () => window.removeEventListener('popstate', pop)
  }, [])

  function start(next) {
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
    if (personal.value || personal.error) switchProfile('personal')
    else open('begin')
  }
  function reveal(next) {
    changePrefs({ hidden: false })
    setStack((items) => [...items.slice(0, -1), next])
  }

  function switchProfile(next) {
    if (profile === next) {
      close()
      return
    }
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
    setMode(prefs.chart)
    setFilters(initialFilters)
    setStack([])
    window.scrollTo({ top: 0 })
  }

  function save(next, message = '', undoable = true) {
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
      setError(
        'Could not save. Your draft is still here. Enable browser storage or free up space, then retry.'
      )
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
      writeLocal('reminders', next)
    } catch {
      setError('The reminder state could not be saved in this browser.')
    }
  }

  function snooze(day) {
    storeReminder({
      ...reminderState,
      snooze: { date: day, until: new Date().getTime() + 900000, workspace: profile },
    })
    setToast({ message: 'Review snoozed for 15 minutes.' })
    close()
  }

  function add() {
    open('entry', { date: page === 'Activity' ? date : today })
  }

  const checkReminder = useEffectEvent(() => {
    if (current) return
    const snoozed = reminderState.snooze?.workspace === profile ? reminderState.snooze : null
    const day = demo
      ? snoozed && timestamp >= snoozed.until && !db.reviewed[snoozed.date]
        ? snoozed.date
        : ''
      : dueReview(db, now, { ...reminderState, snooze: snoozed }, timestamp)
    if (!day) return
    open('review', { date: day })
    storeReminder({
      sent: demo ? reminderState.sent : [...new Set([...(reminderState.sent || []).slice(-14), day])],
      snooze: snoozed ? null : reminderState.snooze,
    })
  })
  const searchShortcut = useEffectEvent((event) => {
    if (event.altKey && event.key.toLowerCase() === 't' && !event.repeat) {
      event.preventDefault()
      toggleTheme()
      return
    }
    if (!current && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault()
      open('search')
    }
  })

  useEffect(() => {
    const timer = window.setInterval(() => tick(Date.now()), 15000)
    const refresh = () => tick(Date.now())
    window.addEventListener('focus', refresh)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', refresh)
    }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => checkReminder(), 0)
    return () => window.clearTimeout(timer)
  }, [timestamp, current, db, demo])
  useEffect(() => {
    const listener = (event) => searchShortcut(event)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])
  useLayoutEffect(() => {
    applyTheme(prefs.theme)
  }, [prefs.theme])
  useEffect(() => {
    if (!toast || current) return
    const timer = window.setTimeout(() => setToast(null), toast.previous ? 12000 : 5500)
    return () => window.clearTimeout(timer)
  }, [toast, current])

  const context = {
    page,
    reportFromHome,
    db,
    items,
    begin,
    start,
    hasLedger: !!personal.value || !!personal.error,
    data,
    month,
    date,
    today,
    real,
    now,
    demo,
    prefs,
    mode,
    report,
    filters,
    error,
    blocked,
    rate,
    payDate,
    salaryDue,
    fmt,
    open,
    close,
    reveal,
    save,
    changePrefs,
    toggleTheme,
    switchProfile,
    goMonth,
    selectDay,
    navigate,
    showReport,
    setReport,
    setFilters,
    setMode,
    snooze,
  }

  return (
    <Shell {...{ context, stack, toast, setToast, profile, add, current }}
      warning={error || blocked || prefState.error || initial.workspaceError}
      blocked={blocked} />
  )
}

function Shell({ context, stack, toast, setToast, profile, add, current, warning, blocked }) {
  const { page, navigate, prefs, demo, today, month, open, changePrefs, save, toggleTheme,
    hasLedger, db, begin, assist } = context
  function navigation(mobile) {
    return nav.map(([name, icon], index) => (
      <div key={name} className="nav-item">
        {mobile && index === 2 && (
          <button type="button" className="mobile-add" onClick={add} aria-label="Add entry">
            <Icon name="plus" size={23} />
            Add
          </button>
        )}
        <button
          type="button"
          className="nav-link"
          aria-current={!assist?.chat && (page === name || (name === 'Plan' && page === 'Bills')) ? 'page' : undefined}
          onClick={() => navigate(name)}
        >
          <Icon name={icon} size={18} />
          {name}
        </button>
      </div>
    ))
  }

  return (
    <AppContext.Provider value={context}>
      <a className="skip" href="#main" onClick={assist ? (e) => {
        e.preventDefault()
        document.getElementById('main').focus()
      } : undefined}>
        Skip to content
      </a>
      {assist?.bar}
      <header className="top" data-page={assist?.chat ? 'Ask' : page}>
        <div className="shell top-inner">
          <button
            type="button"
            className="brand"
            onClick={() => navigate('Home')}
            aria-label="MoneyManager home"
          >
            <span className="brand-icon">
              <BrandMark />
            </span>
            <span>
              Money<span>Manager</span>
            </span>
          </button>
          {!assist?.chat && page !== 'Bills' && (
            <div className="small-heading">{page === 'Home' ? <MonthControl /> : <h1>{page}</h1>}</div>
          )}
          <nav className="desktop-nav" aria-label="Main navigation">
            {navigation(false)}
          </nav>
          <div className="header-actions">
            <IconButton
              className="header-search"
              icon="search"
              label="Search entries"
              onClick={() => open('search')}
            />
            <IconButton
              className="header-private"
              icon={prefs.hidden ? 'eyeOff' : 'eye'}
              label={prefs.hidden ? 'Show amounts' : 'Hide amounts'}
              onClick={() => changePrefs({ hidden: !prefs.hidden })}
            />
            <IconButton
              className="header-theme"
              icon={prefs.theme === 'dark' ? 'sun' : 'moon'}
              label={prefs.theme === 'dark' ? 'Use light theme' : 'Use dark theme'}
              onClick={toggleTheme}
            />
            <button
              className="workspace-icon"
              type="button"
              aria-label={assist ? 'Preview settings' : (demo ? 'Demo' : 'Personal') + ' workspace settings'}
              onClick={() => open('workspace')}
            >
              {assist ? 'Preview' : demo ? 'Demo' : 'Personal'}
              {!assist && <span className="desk-copy"> workspace</span>}
              <Icon name="down" size={15} />
            </button>
            <button className="btn primary desktop-add" type="button" onClick={add}>
              <Icon name="plus" size={20} />
              Add entry
            </button>
          </div>
        </div>
      </header>
      <main className="shell main" id="main" tabIndex={assist ? -1 : undefined} data-private={prefs.hidden}>
        {assist?.conversation}
        {!assist && demo && !prefs.exploring && page === 'Home' && !blocked && (
          <div className="demo-banner">
            <strong>You’re exploring sample data.</strong>
            <button className="text-button" onClick={() => changePrefs({ exploring: true })}>
              Keep exploring
            </button>
            <button className="btn" onClick={begin}>
              {hasLedger ? 'Open my ledger' : 'Start with my own numbers'}
            </button>
          </div>
        )}
        {!assist?.chat && page !== 'Bills' && (
          <div className={'page-head page-head-' + page.toLowerCase()}>
            {page === 'Home' ? (
              <>
                <h1>
                  <MonthControl />
                </h1>
                <span>Through {label(earlier(today, lastDay(month)))}</span>
                <button
                  className="text-button customise"
                  aria-label="Customise home"
                  onClick={() => open('custom')}
                >
                  <Icon name="sliders" />
                  <span>Customise</span>
                </button>
              </>
            ) : (
              <>
                <div className="page-identity">
                  <h1>{page}</h1>
                  <p>{descriptions[page]}</p>
                </div>
                {page !== 'Reports' && <MonthControl />}
              </>
            )}
          </div>
        )}
        {!current && (
          <FormError>{warning}</FormError>
        )}
        <div className="page-stage" hidden={assist?.chat} key={profile + page}>
          {page === 'Home' ? (
            <Home />
          ) : page === 'Activity' ? (
            <Activity />
          ) : page === 'Plan' ? (
            <Plan />
          ) : page === 'Bills' ? (
            <Bills />
          ) : (
            <Reports />
          )}
        </div>
        <footer hidden={assist?.chat} className="footer">
          <span>
            <Icon name="lock" size={15} />
            {assist ? 'Sample only · Clears on reload' : 'Saved in this browser on this device.'}
          </span>
          <button type="button" className="text-button" onClick={() => open('reminder')}>
            <Icon name="bell" size={15} />
            {db.enabled ? 'Nightly review · ' + twelve(db.reminder) + ' IST' : 'Nightly review off'}
          </button>
        </footer>
      </main>
      <nav className="mobile-nav" aria-label="Mobile navigation">
        {navigation(true)}
      </nav>
      {stack.map((modal, index) => (
        modal.kind === 'preview' ? assist.dialog(modal, index) :
        <Popup key={modal.kind + index} modal={modal} back={index > 0} />
      ))}
      {!current && toast && (
        <div className="toast" role="status">
          <Icon name="check" />
          <span>{prefs.hidden ? toast.message.replace(/₹[\d,.]+/g, '••••') : toast.message}</span>
          {toast.previous && (
            <button type="button" onClick={() => save(toast.previous, 'Change undone.', false)}>
              Undo
            </button>
          )}
          <IconButton icon="close" label="Dismiss message" onClick={() => setToast(null)} />
        </div>
      )}
    </AppContext.Provider>
  )
}
