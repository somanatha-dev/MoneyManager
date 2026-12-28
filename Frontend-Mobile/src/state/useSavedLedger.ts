import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from 'react'
import { AppState as Phone, useColorScheme } from 'react-native'
import { startCommand } from '@/domain/commands.js'
import { demoDate, dueReview, formatAmount, fresh } from '@/domain/model.js'
import { migrateLedger, migratePrefs } from '@/domain/storage.js'
import { goTo } from '@/lib/navigate'
import { turnTheme } from '@/theme/turn'
import type { LedgerData, Preferences, Workspace } from '@/types'
import { account } from './account'
import { realAccounts, withPassword } from './accounts'
import { homeDefaults, type AppState, type SaveLedger, type Toast } from './app'
import type { AnySheet, SheetKind, SheetStack } from './sheets'
import { demoLedger, loadAll, loadLedger, store, storeLedger, type ReminderState } from './store'
import { useClock } from './useClock'
import { useLedgerView } from './useLedgerView'
import { useNightlyReminder } from './useNightlyReminder'
import { useSampleAccounts } from './useSampleAccounts'

// These change saved figures, so they never open while amounts are hidden.
const needsAmounts: SheetKind[] = ['salary', 'budget', 'opening', 'setup', 'payment', 'editBill', 'resume', 'begin']
// These work before an account has a ledger. Everything else first asks for the starting numbers.
const needsNothing: SheetKind[] = [
  ...(['begin', 'backup', 'choice', 'confirm', 'custom', 'invite'] as const),
  ...(['me', 'password', 'person', 'reveal', 'signOut'] as const),
]
const notSaved = 'Could not save. What you typed is still here. Free up some space on your phone, then try again.'
const shared = ['chart', 'dayFirst', 'showDay', 'showInsights'] as const
const count = (n: number) => (n === 1 ? '1 change' : n + ' changes')

/**
 * The ledger on screen and everything that changes it: the one of whoever is signed in, or the sample data.
 * What it returns only changes together with something on screen, so sheets, messages and navigation do not
 * redraw the pages.
 */
export function useSavedLedger(
  { sheets, push, pop, popAll, clear }: SheetStack,
  setToast: (toast: Toast | null) => void,
  { paused, ask }: { paused: boolean; ask: (question?: string) => void }
): AppState {
  const now = useClock()
  const real = now.slice(0, 10)
  const phone = useColorScheme() === 'dark' ? 'dark' : 'light'
  const [initial] = useState(() => loadAll(real))
  const [profile, setProfile] = useState(initial.profile)
  const [local, setLocal] = useState(initial.ledger.value)
  const [blocked, setBlocked] = useState(initial.ledger.error)
  const [onPhone, setOnPhone] = useState(initial.personal)
  const [ownPrefs, setPrefs] = useState<Preferences>(() =>
    migratePrefs({ hidden: false, ...homeDefaults, ...initial.prefs.value })
  )
  const [reminders, setReminders] = useState(initial.reminders)
  const [error, setError] = useState('')
  const sample = useSampleAccounts(true)
  const online = useSyncExternalStore(account.subscribe, account.get)
  const mine = profile === 'account'
  const [blank] = useState(() => migrateLedger(fresh(real)))
  const started = !mine || !!online.db
  const db = mine ? (online.db ?? blank) : local
  const prefs = mine ? { ...ownPrefs, ...online.prefs } : ownPrefs
  /** Opens a sheet that asks for the password, and waits for the answer. */
  const confirm = () => new Promise<boolean>((done) => push({ kind: 'confirm', done }))
  const accounts = mine ? realAccounts(online, confirm) : sample
  // A second quick tap still holds the ledger that the first one already replaced.
  const replaced = useRef<LedgerData | null>(null)

  const demo = profile === 'demo'
  const today: string = demo ? demoDate : real
  const { view, setReportFrom, startOver } = useLedgerView(db, today)
  const scheme = prefs.theme || phone

  useNightlyReminder({
    on: !demo && !accounts.signedOut && db.enabled && !!prefs.notify,
    time: db.reminder,
    today: real,
    reviewed: db.reviewed,
  })

  function changePrefs(change: Partial<Preferences>) {
    const next = { ...prefs, ...change }
    setPrefs(next)
    if (mine && shared.some((key) => key in change))
      account.changePrefs(Object.fromEntries(shared.filter((key) => key in change).map((key) => [key, change[key]])))
    if (initial.prefs.error || !store('preferences', next))
      setError('Your settings will last until the app closes. This phone’s storage is not available.')
  }

  function open(kind: SheetKind, options: object = {}) {
    setError('')
    if (!started && !needsNothing.includes(kind)) kind = 'begin'
    const sheet = { kind, ...options } as AnySheet
    const reveals = needsAmounts.includes(kind) || (sheet.kind === 'entry' && (sheet.id || sheet.type === 'salary'))
    push(prefs.hidden && reveals ? { kind: 'reveal', next: sheet } : sheet)
  }

  function told(message: string, undo: Omit<Toast, 'message'>) {
    replaced.current = db
    setError('')
    setToast(message ? { message, ...undo } : null)
    return true
  }
  /** Changes a ledger that is only on this phone. */
  function saveHere(next: LedgerData, message: string, undoable = true) {
    if (profile === 'account' || blocked || !storeLedger(profile, next)) {
      setError(blocked || notSaved)
      return false
    }
    setLocal(next)
    if (profile === 'personal') setOnPhone({ value: next, error: '' })
    return told(message, { previous: undoable ? db : null })
  }
  function undoOnline(key: string, after?: LedgerData, before?: LedgerData) {
    replaced.current = null
    account.undo(key, after, before)
    setToast({ message: 'Change undone.' })
  }
  const save: SaveLedger = (next, message, command) => {
    if (replaced.current === db) return false
    if (!mine) return saveHere(next, message, !!command)
    if (!started) {
      open('begin')
      return false
    }
    const key = command && command !== 'sample' && account.save(command, next, message)
    if (key) return told(message, { undo: () => undoOnline(key, next, db) })
    setError(notSaved)
    return false
  }
  async function restore(next: LedgerData) {
    if (!mine) {
      if (!saveHere(next, 'Everything is restored.')) throw new Error(blocked || notSaved)
      return
    }
    const key = await withPassword(() => account.restore(next), confirm)
    told('Everything is restored.', key ? { undo: () => undoOnline(key) } : {})
    replaced.current = null
  }

  function switchProfile(next: Workspace) {
    if (profile === next) return pop()
    if (!store('workspace', next)) return setError('This phone’s storage is not available. Try again in a moment.')
    if (next !== 'account') {
      const ledger = loadLedger(next, real)
      setLocal(ledger.value)
      setBlocked(ledger.error)
    }
    replaced.current = null
    setProfile(next)
    setError('')
    setToast(null)
    startOver()
    clear()
    goTo('Home')
  }

  /** The first ledger of an account. */
  function start(next: LedgerData) {
    const ledger = migrateLedger(next)
    if (account.save(startCommand(ledger), ledger)) popAll()
    else setError(notSaved)
  }

  function storeReminders(next: ReminderState) {
    setReminders(next)
    if (!store('reminders', next)) setError('The reminder could not be saved on this phone.')
  }
  function snooze(day: string) {
    storeReminders({ ...reminders, snooze: { date: day, until: Date.now() + 900000, workspace: profile } })
    setToast({ message: 'I’ll ask again in 15 minutes.' })
    pop()
  }

  // Asks what is new when the app opens or comes back, and now and then while it is open.
  const signedIn = mine && !!online.me
  useEffect(() => {
    if (!signedIn) return
    const look = () => void account.sync(true)
    look()
    const timer = setInterval(() => Phone.currentState === 'active' && look(), 30000)
    const listener = Phone.addEventListener('change', (state) => (state === 'active' ? look() : account.flush()))
    return () => {
      clearInterval(timer)
      listener.remove()
    }
  }, [signedIn])

  const needsStart = signedIn && online.loaded && !online.db
  const askToStart = useEffectEvent(() => open('begin'))
  useEffect(() => {
    if (!needsStart) return
    const timer = setTimeout(() => askToStart(), 0)
    return () => clearTimeout(timer)
  }, [needsStart])

  // The line at the top of the page keeps saying it. This is for whoever has scrolled away from there.
  const { problem: refused } = online
  const tell = useEffectEvent((message: string) => setToast({ message, problem: true }))
  useEffect(() => {
    if (!refused) return
    const timer = setTimeout(() => tell(refused), 0)
    return () => clearTimeout(timer)
  }, [refused])

  const sheetOpen = sheets.length > 0
  const checkReminder = useEffectEvent(() => {
    if (sheetOpen || paused || accounts.signedOut || needsStart) return
    const at = Date.now()
    const snoozed = reminders.snooze?.workspace === profile ? reminders.snooze : null
    const again = snoozed && at >= snoozed.until && !db.reviewed[snoozed.date]
    const day = demo ? again && snoozed.date : dueReview(db, now, { ...reminders, snooze: snoozed }, at)
    if (!day) return
    open('review', { date: day })
    storeReminders({
      sent: demo ? reminders.sent : [...new Set([...(reminders.sent || []).slice(-14), day])],
      snooze: snoozed ? null : reminders.snooze,
    })
  })
  useEffect(() => {
    const timer = setTimeout(() => checkReminder(), 0)
    return () => clearTimeout(timer)
  }, [now, sheetOpen, db, demo, paused])

  const { offline, waiting } = online
  const connection = waiting.length
    ? `Not connected. ${count(waiting.length)} will be sent as soon as possible.`
    : 'Not connected. These are your figures from the last time.'
  const masked = prefs.hidden ? refused.replace(/₹[\d,.]+/g, '••••') : refused
  const own = online.me ? 'account' : onPhone.value || onPhone.error ? 'phone' : null
  return {
    ...view,
    assist: null,
    workspace: profile,
    real,
    // The demo day is fixed, so its clock is too.
    time: demo ? '21:30' : now.slice(11, 16),
    demo,
    prefs,
    scheme,
    error,
    warning: error || (mine ? masked : blocked) || initial.prefs.error || initial.error,
    notice: mine && offline ? connection : '',
    accounts,
    own,
    onPhone: onPhone.value,
    started,
    unsent: waiting.length,
    fmt: (paise, credit) => formatAmount(paise, prefs.hidden, credit),
    // The assistant is only a sample, so a real ledger does not offer it.
    ask: demo ? ask : null,
    add: (options) => open('entry', { date: today, ...options }),
    begin: () => switchProfile(own === 'phone' ? 'personal' : 'account'),
    start,
    open: open as AppState['open'],
    close: (count) => pop(count),
    reveal(next) {
      changePrefs({ hidden: false })
      push(next, 1)
    },
    save,
    restore,
    resetDemo: () => void saveHere(demoLedger(), 'The demo is back to its first day.'),
    changePrefs,
    setTheme: (theme, from) =>
      turnTheme({ now: scheme, to: theme || phone, from, change: () => changePrefs({ theme }) }),
    switchProfile,
    navigate(to, source = null) {
      if (to === 'Reports') setReportFrom(source ? { section: source } : null)
      popAll()
      goTo(to)
    },
    /** From the sample data, or from what is only on this phone, this leads to the sign-in page. */
    signOut() {
      if (!mine) return switchProfile('account')
      clear()
      setToast(null)
      startOver()
      goTo('Home')
      account.signOut()
    },
    setToast,
    snooze,
  }
}
