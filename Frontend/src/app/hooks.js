import { useEffect, useEffectEvent, useState } from 'react'
import { sampleMe, samplePeople } from '../domain/people.js'
import { readLocal, writeLocal } from '../domain/storage.js'

const plainKeys = { n: 'add', '/': 'search', h: 'hide', t: 'theme' }

// Single keys work when nothing is being typed and no dialog is open. Alt+T and Alt+H always work.
export function useShortcuts(actions, dialogOpen) {
  const onKey = useEffectEvent((event) => {
    if (event.repeat) return
    const key = event.key.toLowerCase()
    const typing = event.target instanceof Element && event.target.closest('input, textarea, select')
    let action
    if (event.altKey) action = { t: 'theme', h: 'hide' }[key]
    else if (event.ctrlKey || event.metaKey) action = !dialogOpen && key === 'k' && 'search'
    else if (!dialogOpen && !typing) action = plainKeys[key]
    if (!action || !actions[action]) return
    event.preventDefault()
    actions[action]()
  })
  useEffect(() => {
    const listener = (event) => onKey(event)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])
}

// A message leaves by itself. One with Undo stays longer, and the clock waits for open dialogs.
export function useToast(dialogOpen) {
  const [toast, setToast] = useState(null)
  useEffect(() => {
    if (!toast || dialogOpen) return
    const timer = setTimeout(() => setToast(null), toast.previous || toast.undo ? 12000 : 5500)
    return () => clearTimeout(timer)
  }, [toast, dialogOpen])
  return [toast, setToast]
}

const isAccounts = (value) => typeof value?.me?.name === 'string' && Array.isArray(value.people)

// Sample accounts until there is a server. `keep` stores them in this browser.
export function useAccounts(keep) {
  const [state, setState] = useState(
    () =>
      (keep && readLocal('accounts', null, isAccounts).value) || { me: sampleMe, people: samplePeople() }
  )
  const [signedOut, setSignedOut] = useState(false)
  function update(change) {
    const next = { ...state, ...change }
    setState(next)
    if (!keep) return
    try {
      writeLocal('accounts', next)
    } catch {
      // The change still applies until the page is closed.
    }
  }
  return { ...state, update, signedOut, setSignedOut }
}
