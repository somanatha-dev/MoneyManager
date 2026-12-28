import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { homeDefaults, initialFilters, pageFrom } from '../../app/context.js'
import { useAccounts, useShortcuts, useToast } from '../../app/hooks.js'
import { Shell } from '../../app/Shell.jsx'
import { applyTheme, endReveal, revealTheme } from '../../app/theme.js'
import { unpaid } from '../../domain/bills.js'
import { datePart, dayOf, earlier, effective, formatAmount, lastDay, summary, uid } from '../../domain/model.js'
import { isLedger, isPreferences, readLocal } from '../../domain/storage.js'
import { dates } from './answers.js'
import { Bar, Masked } from './Bar.jsx'
import { Chat } from './Chat.jsx'
import { PreviewDialog } from './PreviewDialog.jsx'
import { fixture, scenarios, today } from './sample.js'
import { BillTools, DescribeButton, Observation, PlanTools, ReportTools, Suggestion } from './tools.jsx'
import { useChats } from './useChats.js'
import './preview.css'

const route = () => location.hash.split('/')[1]

export default function Preview({ question }) {
  const [instance, restart] = useState({ id: 0, scenario: scenarios[0], question })
  function reset(scenario, theme) {
    history.replaceState(null, '', '#Preview/Home')
    restart({ scenario, theme, id: instance.id + 1 })
  }
  return <Session key={instance.id} reset={reset} {...instance} />
}

// Stands in for the ledger controller. Everything lives in memory and nothing is ever stored.
function Session({ scenario, theme, question, reset }) {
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
  const [error, setError] = useState('')
  const [page, setPage] = useState(() => pageFrom(route()))
  const [chat, setChat] = useState(route() === 'Ask')
  const [date, selectDay] = useState(today)
  const [stack, setStack] = useState([])
  const [reportFrom, setReportFrom] = useState(null)
  const [filters, setFilters] = useState(initialFilters)
  const [toast, setToast] = useToast(stack.length > 0)
  const [sessionId] = useState(uid)
  const accounts = useAccounts(false)
  const latestSaved = useRef(null)
  const origin = useRef(null)

  const month = datePart(date)
  const from = month + '-01'
  const to = earlier(today, lastDay(month))
  const data = summary(db, from, to)
  const rate = effective(db.rates, month)
  const payDate = dayOf(month, rate.payday || 1)
  const active = prefs.assistance && !prefs.hidden
  const chats = useChats(db, active && chat, question)

  function save(next, message, undoable = true) {
    if (latestSaved.current === db || prefs.hidden) return false
    if (!isLedger(next)) {
      setError('Check the sample entries and try again.')
      return false
    }
    latestSaved.current = db
    update(next)
    setError('')
    setToast(message ? { message, previous: undoable ? db : null } : null)
    return true
  }

  function open(kind, options = {}) {
    if (prefs.hidden) return
    setError('')
    const modal = { kind, ...options, opener: document.activeElement }
    if (kind === 'addBill' && active) modal.describe = <DescribeButton view="bills">Describe bills</DescribeButton>
    history.pushState({ sample: sessionId, page, chat, depth: stack.length + 1 }, '')
    setStack((list) => [...list, modal])
  }
  function panel(view, options = {}) {
    open('preview', { view, ...options })
  }
  function close(count = 1) {
    const n = Math.min(stack.length, Number.isInteger(count) ? count : 1)
    if (n && history.state?.sample === sessionId && history.state.depth >= n) history.go(-n)
    setStack((list) => list.slice(0, -n))
    setError('')
  }

  function navigate(view, source = null) {
    chats.stop()
    setChat(false)
    setPage(view)
    if (view === 'Reports') setReportFrom(source)
    setStack([])
    setToast(null)
    history.pushState({ sample: sessionId, page: view, chat: false, depth: 0 }, '', '#Preview/' + view)
    window.scrollTo(0, 0)
  }
  // Opens the chat with a typed question, or with the entries behind what is on screen.
  function ask(text = '', context = null) {
    if (!active) return
    if (!chat) origin.current = { focus: stack[0]?.opener || document.activeElement, y: scrollY }
    if (text || context) chats.create(context, text)
    // Evidence opens from a sheet. Back should then land on what opened the sheet.
    const method = stack.length ? 'replaceState' : 'pushState'
    history[method]({ sample: sessionId, page, chat: true, depth: 0 }, '', '#Preview/Ask')
    setChat(true)
    setStack([])
    setToast(null)
    window.scrollTo(0, 0)
  }
  function askAbout(title, rows, a, b, extra = {}) {
    ask('', { title: title + ' · ' + dates(a, b), ids: rows.map((row) => row.id), from: a, to: b, ...extra })
  }
  function back() {
    if (origin.current) history.back()
    else navigate(page)
  }

  function changePrefs(change) {
    if ('hidden' in change || change.assistance === false) {
      endReveal()
      chats.stop()
      setToast(null)
      setStack([])
      setError('')
    }
    if (change.assistance === false) {
      setChat(false)
      history.replaceState({ sample: sessionId, page, chat: false, depth: 0 }, '', '#Preview/' + page)
    }
    const commit = () => setPrefs((current) => ({ ...current, ...change }))
    if (change.theme) revealTheme(() => flushSync(commit))
    else commit()
  }
  function toggleTheme() {
    changePrefs({ theme: prefs.theme === 'dark' ? 'light' : 'dark' })
  }
  function exit() {
    endReveal()
    chats.stop()
    location.replace('#Home')
  }

  useLayoutEffect(() => applyTheme(prefs.theme), [prefs.theme])
  useLayoutEffect(() => {
    const restore = history.scrollRestoration
    history.scrollRestoration = 'manual'
    history.replaceState(
      { sample: sessionId, page: pageFrom(route()), chat: route() === 'Ask', depth: 0 },
      ''
    )
    window.scrollTo(0, 0)
    return () => {
      history.scrollRestoration = restore
      endReveal()
    }
  }, [sessionId])

  const onPop = useEffectEvent((event) => {
    if (!location.hash.startsWith('#Preview')) return
    const target = event.state?.sample === sessionId ? event.state : { page: 'Home' }
    setStack((list) => list.slice(0, target.depth || 0))
    setError('')
    setPage(target.page)
    setChat(!!target.chat && prefs.assistance)
    if (target.chat || !chat) return
    const source = origin.current
    origin.current = null
    requestAnimationFrame(() => {
      source?.focus?.focus({ preventScroll: true })
      window.scrollTo(0, source?.y || 0)
    })
  })
  const onEscape = useEffectEvent((event) => {
    if (event.key !== 'Escape' || !chat || stack.length || prefs.hidden) return
    event.preventDefault()
    back()
  })
  useEffect(() => {
    const pop = (event) => onPop(event)
    const escape = (event) => onEscape(event)
    window.addEventListener('popstate', pop)
    window.addEventListener('keydown', escape)
    return () => {
      window.removeEventListener('popstate', pop)
      window.removeEventListener('keydown', escape)
    }
  }, [])

  const add = (options) => open('entry', { date: page === 'Activity' ? date : today, ...options })
  useShortcuts(
    {
      add: () => add(),
      search: () => open('search'),
      hide: () => changePrefs({ hidden: !prefs.hidden }),
      theme: toggleTheme,
    },
    stack.length > 0 || prefs.hidden || accounts.signedOut
  )

  // What the app's screens show only while the preview is on.
  const assist = {
    active,
    chat,
    chats,
    panel,
    back,
    exit,
    askAbout,
    reset: (which) => reset(which, prefs.theme),
    scenario,
    rules,
    setRules,
    dismissed,
    dismiss,
    bar: <Bar />,
    conversation: chat && active ? <Chat /> : null,
    dialog: (modal, index) => <PreviewDialog key={modal.view + index} modal={modal} back={index > 0} />,
    home: active && <Observation />,
    plan: active && <PlanTools />,
    bills: active && <BillTools />,
    activity: (rows, a, b) =>
      active && (
        <button type="button" className="text-button" onClick={() => askAbout('Activity', rows, a, b)}>
          Ask about these entries
        </button>
      ),
    reports: ({ period, rows }) => active && <ReportTools period={period} rows={rows} />,
    describe: active && <DescribeButton view="entries">Describe entries</DescribeButton>,
    suggest: (props) => active && prefs.categoryHints && <Suggestion {...props} />,
  }
  const context = {
    assist,
    page,
    db,
    data,
    items: unpaid(db, today),
    month,
    date,
    today,
    real: today,
    now: today + 'T21:30:00',
    time: '21:30',
    demo: true,
    prefs,
    filters,
    reportFrom,
    error,
    rate,
    payDate,
    salaryDue: !!rate.salary && !data.salary && payDate <= today,
    accounts,
    toast,
    fmt: (value, credit) => formatAmount(value, prefs.hidden, credit),
    ask: active ? ask : null,
    add,
    open,
    close,
    save,
    changePrefs,
    toggleTheme,
    goMonth: (value) => value <= datePart(today) && selectDay(earlier(today, lastDay(value))),
    selectDay,
    navigate,
    setFilters,
    setToast,
    snooze: () => {
      close()
      setToast({ message: 'Review dismissed for this preview.' })
    },
  }

  if (prefs.hidden) return <Masked show={() => changePrefs({ hidden: false })} exit={exit} />
  return <Shell context={context} stack={stack} workspace="sample" warning={error} />
}
