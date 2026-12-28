import { useEffect, useLayoutEffect, useState, useRef } from 'react'
import { AppContext, homeDefaults, initialFilters } from '../../app/context.js'
import { applyTheme, endCrossfade, crossfadeTheme } from '../../app/theme.js'
import {
  datePart,
  dayOf,
  earlier,
  effective,
  formatAmount,
  lastDay,
  summary,
  uid,
  during,
  expenses,
  levels,
} from '../../domain/model.js'
import { unpaid } from '../../domain/bills.js'
import { isLedger, isPreferences, readLocal } from '../../domain/storage.js'
import { Icon } from '../../components/icons.jsx'
import { fixture, today, scenarios } from './sample.js'
import { dates } from './answers.js'
import { Bar, Observation, PlanTools, BillTools, PreviewDialog, Suggestion } from './Surfaces.jsx'
import { Chat } from './Chat.jsx'
import { useChats } from './useChats.js'
import './preview.css'

const pages = ['Home', 'Activity', 'Plan', 'Reports', 'Bills']
const route = () => location.hash.split('/')[1]
export default function Preview({ Shell }) {
  const [instance, restart] = useState({ id: 0, scenario: scenarios[0] })
  function reset(scenario, theme) {
    history.replaceState(null, '', '#Preview/Home')
    restart({ scenario, theme, id: instance.id + 1 })
  }
  return <Session key={instance.id} {...{ Shell, reset, ...instance }} />
}

function Session({ Shell, scenario, theme, reset }) {
  const [db, update] = useState(() => fixture(scenario))
  const [prefs, setPrefs] = useState(() => {
    const { value } = readLocal('preferences', {}, isPreferences)
    return {
      ...homeDefaults,
      ...value,
      theme: theme || value.theme || 'light',
      exploring: true,
      assistance: true,
      categoryHints: true,
      recurring: true,
      insights: true,
    }
  })
  const [rules, setRules] = useState({})
  const [dismissed, dismiss] = useState([])
  const [toast, setToast] = useState(null)
  const [error, setError] = useState('')
  const [page, setPage] = useState(() => (pages.includes(route()) ? route() : 'Home'))
  const [chat, setChat] = useState(route() === 'Ask')
  const [date, selectDay] = useState(today)
  const [stack, setStack] = useState([])
  const [mode, setMode] = useState(prefs.chart)
  const [report, setReport] = useState('Spending')
  const [reportFromHome, fromHome] = useState(false)
  const [filters, setFilters] = useState(initialFilters)
  const [sessionId] = useState(uid)
  const guard = useRef(null),
    origin = useRef(null)
  const month = datePart(date),
    to = earlier(today, lastDay(month)),
    from = month + '-01'
  const data = summary(db, from, to),
    rate = effective(db.rates, month),
    payDate = dayOf(month, rate.payday || 1)
  const current = stack.at(-1),
    items = unpaid(db, today)
  const active = prefs.assistance && !prefs.hidden
  const chats = useChats(db, active && chat)
  const fmt = (v, pos) => formatAmount(v, prefs.hidden, pos)

  // No reference to the ledger controller or its persistence methods.
  function save(next, message, undoable = true) {
    if (guard.current === db || prefs.hidden) return false
    if (!isLedger(next)) {
      setError('Check the sample entries and try again.')
      return false
    }
    guard.current = db
    update(next)
    setError('')
    setToast(message ? { message, previous: undoable ? db : null } : null)
    return true
  }
  function state(depth = 0) {
    return { sample: sessionId, page, chat, depth }
  }
  function open(kind, options = {}) {
    if (prefs.hidden) return
    setError('')
    const modal = kind === 'workspace' ? { kind: 'preview', view: 'settings' } : { kind, ...options }
    if (kind === 'addBill' && active)
      modal.describe = (
        <button className="text-button" onClick={() => panel('bills')}>
          Describe bills <Icon name="arrow" />
        </button>
      )
    modal.opener = document.activeElement
    history.pushState(state(stack.length + 1), '')
    setStack((s) => [...s, modal])
  }
  function panel(view, options = {}) {
    open('preview', { view, ...options })
  }
  function close(count = 1) {
    const n = Math.min(stack.length, Number.isInteger(count) ? count : 1)
    if (n && history.state?.sample === sessionId && history.state.depth >= n) history.go(-n)
    setStack((s) => s.slice(0, -n))
    setError('')
  }
  function navigate(view, source) {
    if (view === 'Ask' && !active) return
    if (view === 'Ask' && !chat) {
      origin.current = { focus: stack[0]?.opener || document.activeElement, y: scrollY }
      if (source) chats.create(source)
    }
    if (view !== 'Ask') {
      chats.stop()
      setPage(view)
      if (view === 'Reports') {
        fromHome(!!source)
        setReport(source === 'Priority' ? 'Priorities' : source === 'Money flow' ? source : 'Spending')
      }
    }
    setChat(view === 'Ask')
    setStack([])
    setToast(null)
    // Evidence opens from a dialog. Back should land directly on its trigger.
    const method = view === 'Ask' && stack.length ? 'replaceState' : 'pushState'
    history[method](
      { sample: sessionId, page: view === 'Ask' ? page : view, chat: view === 'Ask', depth: 0 },
      '',
      '#Preview/' + view
    )
    window.scrollTo(0, 0)
  }
  function back() {
    if (origin.current) history.back()
    else navigate(page)
  }
  function changePrefs(change) {
    if ('hidden' in change || change.assistance === false) {
      endCrossfade()
      chats.stop()
      setToast(null)
      if (change.hidden) {
        setStack([])
        setError('')
      }
      if (change.assistance === false) {
        setChat(false)
        setStack([])
        history.replaceState({ ...state(), chat: false }, '', '#Preview/' + page)
      }
    }
    const set = () => setPrefs((p) => ({ ...p, ...change }))
    if (change.theme) crossfadeTheme(set)
    else set()
  }
  function toggleTheme() {
    changePrefs({ theme: prefs.theme === 'dark' ? 'light' : 'dark' })
  }
  function exit() {
    endCrossfade()
    chats.stop()
    location.replace('#Home')
  }
  useLayoutEffect(() => {
    applyTheme(prefs.theme)
  }, [prefs.theme])
  useLayoutEffect(() => {
    const restore = history.scrollRestoration
    history.scrollRestoration = 'manual'
    history.replaceState(
      {
        sample: sessionId,
        page: pages.includes(route()) ? route() : 'Home',
        chat: route() === 'Ask',
        depth: 0,
      },
      ''
    )
    window.scrollTo(0, 0)
    return () => {
      history.scrollRestoration = restore
      endCrossfade()
    }
  }, [sessionId])
  useEffect(() => {
    function pop(e) {
      if (!location.hash.startsWith('#Preview')) return
      const target = e.state?.sample === sessionId ? e.state : { page: 'Home' }
      setStack((s) => s.slice(0, target.depth || 0))
      setError('')
      setPage(target.page)
      setChat(!!target.chat && prefs.assistance)
      if (!target.chat && chat) {
        const source = origin.current
        origin.current = null
        requestAnimationFrame(() => {
          source?.focus?.focus({ preventScroll: true })
          window.scrollTo(0, source?.y || 0)
        })
      }
    }
    function key(e) {
      if (e.altKey && !e.repeat && e.key.toLowerCase() === 'h') {
        e.preventDefault()
        changePrefs({ hidden: true })
      }
      if (e.altKey && !e.repeat && e.key.toLowerCase() === 't') {
        e.preventDefault()
        toggleTheme()
      }
      if (e.key === 'Escape' && chat && !current && !prefs.hidden) {
        e.preventDefault()
        back()
      }
      if (!current && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        open('search')
      }
    }
    window.addEventListener('popstate', pop)
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('popstate', pop)
      window.removeEventListener('keydown', key)
    }
  })
  useEffect(() => {
    if (!toast || current) return
    const token = setTimeout(() => setToast(null), toast.previous ? 12000 : 5000)
    return () => clearTimeout(token)
  }, [toast, current])

  const ask = (title, rows, a, b, extra = {}) =>
    navigate('Ask', {
      title: [title, dates(a, b)].join(' · '),
      ids: rows.map((r) => r.id),
      from: a,
      to: b,
      ...extra,
    })
  const tools = (title, rows, a, b, extra) =>
    active && (
      <button className="text-button ai-link" onClick={() => ask(title, rows, a, b, extra)}>
        {title.startsWith('Activity') ? 'Ask about selection' : 'Explain this trend'}{' '}
        <Icon name="out" size={15} />
      </button>
    )
  const assist = {
    active,
    chat,
    chats,
    panel,
    back,
    exit,
    reset: (which) => reset(which, prefs.theme),
    scenario,
    rules,
    setRules,
    dismissed,
    dismiss,
    bar: <Bar />,
    conversation: chat && active ? <Chat /> : null,
    dialog: (modal, index) => <PreviewDialog key={modal.view + index} modal={modal} back={index > 0} />,
    home: active && (
      <>
        <Observation />
        {tools(mode === 'Pace' ? 'Spending pace · ' + date : mode, data.rows, from, to, {
          pace: mode === 'Pace',
          point: date,
        })}
      </>
    ),
    plan: active && <PlanTools />,
    bills: active && <BillTools />,
    activity: (rows, a, b) =>
      filters.view === 'Calendar'
        ? tools('Activity', during(db.rows, date, date), date, date)
        : tools(
            [
              'Activity',
              filters.q,
              filters.type,
              db.cats.find((c) => c.id === filters.cat)?.name,
              levels[filters.level],
              db.bills.find((b) => b.group === filters.bill)?.name,
            ]
              .filter(Boolean)
              .join(' · '),
            rows,
            a,
            b
          ),
    reports: ({ period, point, rows, category, level }) => {
      if (!active) return null
      const filtered = report === 'Priorities' && matchMedia('(max-width:720px)').matches
      const span = report === 'Spending' ? point : null
      const group = filtered
        ? expenses(rows).filter((r) => r.level === level && (!category || r.cat === category))
        : rows
      return (
        <div className="ai-inline">
          {tools(
            [
              report,
              span && (period.from !== span.a || period.to !== span.b) && dates(period.from, period.to),
              filtered && levels[level],
              filtered && db.cats.find((c) => c.id === category)?.name,
            ]
              .filter(Boolean)
              .join(' · '),
            span?.rows || group,
            span?.a || period.from,
            span?.b || period.to
          )}
          <button className="text-button" onClick={() => panel('review', { to: period.to })}>
            Monthly review <Icon name="right" />
          </button>
        </div>
      )
    },
    describe: active && (
      <button className="text-button ai-describe" type="button" onClick={() => panel('entries')}>
        Describe entries <Icon name="arrow" />
      </button>
    ),
    suggest: (props) => active && prefs.categoryHints && <Suggestion {...props} />,
  }
  const context = {
    assist,
    db,
    data,
    prefs,
    date,
    month,
    today,
    real: today,
    now: today + 'T21:30:00',
    demo: true,
    rate,
    payDate,
    salaryDue: !!rate.salary && !data.salary && payDate <= today,
    items,
    fmt,
    save,
    open,
    close,
    changePrefs,
    toggleTheme,
    navigate,
    showReport: (n) => navigate('Reports', n),
    selectDay,
    goMonth: (m) => selectDay(earlier(today, lastDay(m))),
    page,
    mode,
    setMode,
    filters,
    setFilters,
    report,
    setReport,
    reportFromHome,
    error,
    snooze: () => {
      close()
      setToast({ message: 'Review dismissed for this preview.' })
    },
  }
  if (prefs.hidden)
    return (
      <main className="shell ai-mask">
        <Icon name="lock" size={32} />
        <h1>Preview hidden</h1>
        <p>Amounts, conversations and sample entries are concealed.</p>
        <button className="btn primary" onClick={() => changePrefs({ hidden: false })}>
          Show amounts
        </button>
        <button className="text-button" onClick={exit}>
          Leave preview
        </button>
      </main>
    )
  return (
    <AppContext.Provider value={context}>
      <Shell
        {...{
          context,
          stack,
          toast,
          setToast,
          current,
          warning: error,
          profile: 'sample',
          add: () => open('entry', { date: page === 'Activity' ? date : today }),
        }}
      />
    </AppContext.Provider>
  )
}
