import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { AppState as Phone, useColorScheme } from 'react-native'
import { withPassword, type AccountState, type SharedPrefs } from '@/domain/account.js'
import { startCommand } from '@/domain/commands.js'
import { dueReview, formatAmount, fresh } from '@/domain/model.js'
import { isControl } from '@/domain/people.js'
import { migrateLedger } from '@/domain/storage.js'
import { clearBackups } from '@/lib/backup'
import { onConnected } from '@/lib/connection'
import { goTo, goToControl } from '@/lib/navigate'
import { paletteFor } from '@/theme/palette'
import { turnTheme } from '@/theme/turn'
import type { LedgerData, Preferences } from '@/types'
import { account } from './account'
import { accountsOf } from './accounts'
import { homeDefaults, type AppState, type SaveLedger, type Toast } from './app'
import type { AnySheet, SheetKind, SheetStack } from './sheets'
import { loadPhone, loadReminders, store, type ReminderState } from './store'
import { useClock } from './useClock'
import { useLedgerView } from './useLedgerView'
import { useNightlyReminder } from './useNightlyReminder'
import { useSeveral } from './useSeveral'

// These change saved figures, so they never open while amounts are hidden.
const needsAmounts: SheetKind[] = ['salary', 'budget', 'opening', 'setup', 'payment', 'editBill', 'resume', 'begin']
// These work before an account has a ledger. Everything else first asks for the starting numbers.
const needsNothing: SheetKind[] = [
  ...(['begin', 'backup', 'choice', 'confirm', 'confirmEmail', 'custom', 'devices', 'invite', 'leave'] as const),
  ...(['lock', 'me', 'password', 'privacy', 'recoveryCodes', 'report', 'reports', 'reveal'] as const),
  ...(['separate', 'signOut'] as const),
  ...([
    'history',
    'newAddress',
    'person',
    'personDetails',
    'personPassword',
    'personRules',
    'removePerson',
    'stopPerson',
  ] as const),
]
const notSaved = 'Could not save. What you typed is still here. Free up some space on your phone, then try again.'
const count = (n: number) => (n === 1 ? '1 change' : n + ' changes')

type Options = {
  online: AccountState
  error: string
  setError: (error: string) => void
  /** Nothing may open by itself right now. */
  paused: boolean
}

/**
 * The ledger of whoever is signed in, and everything that changes it. What it returns only changes together with
 * something on screen, so sheets, messages and navigation do not redraw the pages.
 */
export function useSavedLedger(
  { sheets, push, pop, popAll, clear }: SheetStack,
  setToast: (toast: Toast | null) => void,
  { online, error, setError, paused }: Options
): AppState {
  const now = useClock()
  const today = now.slice(0, 10)
  const phone = useColorScheme() === 'dark' ? 'dark' : 'light'
  const [kept] = useState(loadPhone)
  const [device, setDevice] = useState(kept.prefs)
  // Shown behind the first questions of a new account. It is empty, and never saved.
  const [blank] = useState(() => migrateLedger(fresh(today)))
  const { me, offline, waiting, problem: refused } = online
  const started = !!online.db
  const who = me?.id ?? ''
  const { list, covered } = useSeveral()
  // What was asked already is kept for each account. Before there could be several, it was one for the phone.
  const [asked, setAsked] = useState({ who, reminders: loadReminders(who) })
  if (asked.who !== who) setAsked({ who, reminders: loadReminders(who) })
  const { reminders } = asked
  // While the ledger is on its way for the first time, nobody knows yet whether there is one.
  const control = !!me && online.loaded && isControl(me, online.db)
  const db = online.db ?? blank
  const prefs: Preferences = { ...homeDefaults, ...online.prefs, ...device, hidden: !!device.hidden }
  /** Opens a sheet that asks for the password, and waits for the answer. */
  const confirm = () => new Promise<boolean>((done) => push({ kind: 'confirm', done }))
  const accounts = accountsOf(online, confirm)
  const { view, setReportFrom, startOver, applyFilters } = useLedgerView(db, today)
  const scheme = prefs.theme || phone
  const sheetOpen = sheets.length > 0

  useNightlyReminder({
    who: started ? who : '',
    name: list.length > 1 && me ? me.name : '',
    on: db.enabled && !!prefs.notify,
    time: db.reminder,
    today,
    reviewed: db.reviewed,
  })

  /** The look and the reminders belong to this phone. How Home is laid out follows the account. */
  function changePrefs(change: Partial<Preferences>) {
    const { theme, hidden, notify, ...home } = change
    if (Object.keys(home).length) account.changePrefs(home as SharedPrefs)
    if (!['theme', 'hidden', 'notify'].some((key) => key in change)) return
    const next = {
      theme: 'theme' in change ? theme : device.theme,
      hidden: hidden ?? device.hidden,
      notify: notify ?? device.notify,
    }
    setDevice(next)
    if (kept.error || !store('preferences', { ...next, version: 2 }))
      setError('Your settings will last until the app closes. This phone’s storage is not available.')
  }

  function open(kind: SheetKind, options: object = {}) {
    setError('')
    if (!started && !needsNothing.includes(kind)) {
      // There is nothing to start on the super admin page.
      if (control) return
      kind = 'begin'
    }
    const sheet = { kind, ...options } as AnySheet
    const reveals =
      needsAmounts.includes(kind) ||
      (sheet.kind === 'entry' && (sheet.id || sheet.type === 'salary')) ||
      // Names of chats, goals and prepared changes all repeat amounts.
      (sheet.kind === 'assist' && sheet.view !== 'settings')
    push(prefs.hidden && reveals ? { kind: 'reveal', next: sheet } : sheet)
  }

  // ---- Changing the ledger

  // A second quick tap still holds the ledger that the first one already replaced.
  const replaced = useRef<LedgerData | null>(null)
  useEffect(() => {
    replaced.current = null
  }, [db])
  function undo(key: string, after?: LedgerData, before?: LedgerData) {
    account.undo(key, after, before)
    setToast({ message: 'Change undone.' })
  }
  const save: SaveLedger = (next, message, command, undone) => {
    if (replaced.current === db) return false
    if (!started) {
      open('begin')
      return false
    }
    const key = account.save(command, next, message, undone)
    if (!key) {
      setError(notSaved)
      return false
    }
    replaced.current = db
    setError('')
    setToast(message ? { message, undo: () => undo(key, next, db) } : null)
    return true
  }
  async function restore(next: LedgerData, message = 'Everything is restored.') {
    const key = await withPassword(() => account.restore(next), confirm)
    setError('')
    setToast({ message, undo: key ? () => undo(key) : undefined })
  }
  /** The first ledger of an account. */
  function start(next: LedgerData) {
    const ledger = migrateLedger(next)
    if (account.save(startCommand(ledger), ledger)) popAll()
    else setError(notSaved)
  }

  // The line at the top of the page keeps saying it. This is for whoever has scrolled away from there.
  const tell = useEffectEvent((message: string) => setToast({ message, problem: true }))
  useEffect(() => {
    if (!refused) return
    const timer = setTimeout(() => tell(refused), 0)
    return () => clearTimeout(timer)
  }, [refused])

  // ---- Keeping up with the server

  // Nothing of one account stays on screen for the next. `home` also goes back to the first page.
  const before = useRef({ who, control })
  const letGo = useEffectEvent((home: boolean) => {
    clear()
    setToast(null)
    setError('')
    startOver()
    if (home) goTo('Home')
  })
  // Another one is on its way, and nobody sees this any more. The super admin page goes away as a whole.
  const leaves = useEffectEvent(() => who && letGo(!control))
  useEffect(() => {
    if (covered) leaves()
  }, [covered])
  // Nobody is open, or another one is. Then its pages are there already, and it is on the first one.
  useEffect(() => {
    const last = before.current
    before.current = { who, control }
    if (last.who && last.who !== who) letGo(!who && !last.control)
  }, [who, control])

  // Asks what is new when the app opens or comes back, and now and then while it is open.
  const signedIn = !!me
  const look = useEffectEvent(() => void account.look((started || control) && sheetOpen))
  // What waits is sent at once, also while a sheet is open.
  const connected = useEffectEvent(() => {
    if (!offline) return
    if (waiting.length) void account.sync()
    look()
  })
  useEffect(() => {
    if (!signedIn) return
    look()
    const timer = setInterval(() => Phone.currentState === 'active' && look(), 30000)
    const listener = Phone.addEventListener('change', (state) => (state === 'active' ? look() : account.flush()))
    const stop = onConnected(() => connected())
    return () => {
      clearInterval(timer)
      listener.remove()
      stop()
    }
  }, [signedIn, who])
  // Files that were made for sharing hold every entry. They go with the account, also when someone else ended it.
  useEffect(() => {
    if (!signedIn) clearBackups()
  }, [signedIn])

  const needsStart = signedIn && online.loaded && !started && !control
  const askToStart = useEffectEvent(() => open('begin'))
  useEffect(() => {
    if (!needsStart) return
    const timer = setTimeout(() => askToStart(), 0)
    return () => clearTimeout(timer)
  }, [needsStart, who])

  // ---- The nightly review

  function storeReminders(next: ReminderState) {
    setAsked({ who, reminders: next })
    if (!store('reminders.' + who, next)) setError('The reminder could not be saved on this phone.')
  }
  function snooze(day: string) {
    storeReminders({ ...reminders, snooze: { date: day, until: Date.now() + 900000, who: accounts.me.id } })
    setToast({ message: 'I’ll ask again in 15 minutes.' })
    pop()
  }
  const checkReminder = useEffectEvent(() => {
    if (sheetOpen || paused || !started) return
    const snoozed = reminders.snooze?.who === accounts.me.id ? reminders.snooze : null
    const day = dueReview(db, now, { ...reminders, snooze: snoozed }, Date.now())
    if (!day) return
    open('review', { date: day })
    storeReminders({
      sent: [...new Set([...(reminders.sent || []).slice(-14), day])],
      snooze: snoozed ? null : reminders.snooze,
    })
  })
  useEffect(() => {
    const timer = setTimeout(() => checkReminder(), 0)
    return () => clearTimeout(timer)
  }, [now, sheetOpen, db, paused])

  const connection = waiting.length
    ? `Not connected. ${count(waiting.length)} will be sent as soon as possible.`
    : `Not connected. ${control ? 'This is how it was' : 'These are your figures from'} the last time.`
  return {
    ...view,
    assist: null,
    time: now.slice(11, 16),
    prefs,
    scheme,
    error,
    warning: error || (prefs.hidden ? refused.replace(/₹[\d,.]+/g, '••••') : refused) || kept.error,
    notice: signedIn && offline ? connection : '',
    accounts,
    askPassword: confirm,
    control,
    started,
    unsent: waiting.length,
    fmt: (paise, credit) => formatAmount(paise, prefs.hidden, credit),
    // See SavedApp.
    ask: null,
    add: (options) => open('entry', { date: today, ...options }),
    start,
    open: open as AppState['open'],
    close: (count) => pop(count),
    reveal(next) {
      changePrefs({ hidden: false })
      push(next, 1)
    },
    save,
    restore,
    changePrefs,
    setTheme(theme, from) {
      const to = theme || phone
      turnTheme({ now: scheme, to, page: paletteFor(to, control).page, from, change: () => changePrefs({ theme }) })
    },
    navigate(to, source = null) {
      if (to === 'Reports') setReportFrom(source ? { section: source } : null)
      popAll()
      if (control) goToControl(to)
      else goTo(to)
    },
    showEntries(filters) {
      applyFilters(filters)
      popAll()
      goTo('Activity')
    },
    async leave(password, code) {
      const step = await account.closeAccount(password, code)
      if (step) return step
    },
    signOut() {
      clear()
      setToast(null)
      account.signOut()
    },
    setToast,
    snooze,
  }
}
