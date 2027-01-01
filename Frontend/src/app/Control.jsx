import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { controlName, controlPages } from '../domain/control.js'
import { accountsOf } from './accounts.js'
import { ControlShell } from './ControlShell.jsx'
import { useClock, useDevice, useNews, usePages, useShortcuts, useSteady, useToast } from './hooks.js'
import { account, shown } from './session.js'

const pages = controlPages.map(([name]) => name)
const pageOf = (name) => pages.find((page) => page === name) || pages[0]
const title = controlName + ' · MoneyManager'

/** The app of the account that runs MoneyManager: other people's accounts, and whether everything works. No money. */
export function Control() {
  const online = useSyncExternalStore(account.subscribe, shown)
  const today = useClock().slice(0, 10)
  const [error, setError] = useState('')
  const { device, change, toggleTheme, problem } = useDevice(setError, 'control')
  const { page, stack, go, push, close } = usePages({ first: pageOf(location.hash.slice(1)), pageOf })
  const isCovered = stack.length > 0
  const [toast, setToast] = useToast(isCovered)
  useNews(() => account.look(isCovered))
  useShortcuts({ theme: toggleTheme }, isCovered)
  useEffect(() => {
    const before = document.title
    document.title = title
    return () => void (document.title = before)
  }, [])

  /** Says what went wrong: in the open sheet, or else in a message and at the top of the page. */
  function warn(failure) {
    setError(failure.message)
    if (!isCovered) setToast({ message: failure.message, problem: true })
    return false
  }
  function open(kind, options = {}) {
    setError('')
    push({ kind, ...options })
  }
  function navigate(view) {
    if (view === page) close(99)
    else go(view)
  }
  /** Opens a sheet that asks for the password, and waits for the answer. */
  const confirm = () => new Promise((done) => open('confirm', { done }))
  function changePrefs({ theme, ...own }) {
    if (Object.keys(own).length) account.changePrefs(own)
    change({ theme })
  }

  const steady = useSteady({ open, close, confirm, warn, navigate, changePrefs, toggleTheme })
  const { me, people, offline } = online
  const accounts = useMemo(() => accountsOf({ me, people }, steady), [me, people, steady])
  const prefs = useMemo(() => ({ ...online.prefs, theme: device.theme, hidden: false }), [online.prefs, device.theme])
  const context = useMemo(
    () => ({ ...steady, control: true, accounts, today, prefs, error, setToast }),
    [steady, accounts, today, prefs, error, setToast]
  )
  return <ControlShell {...{ context, page, stack, toast, offline }} warning={error || online.problem || problem} />
}
