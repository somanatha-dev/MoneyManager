import { useEffect, useSyncExternalStore } from 'react'
import { useApp } from '../../app/context.js'
import { changedText } from '../../domain/rules.js'

/** What is switched off or limited: the last answer at once, and a fresh one as soon as it is here. */
export function useRules(id = '') {
  const { accounts, setToast, warn } = useApp()
  const { rules } = accounts
  useEffect(() => {
    rules.load()
    if (id) rules.load(id)
  }, [rules, id])
  const state = useSyncExternalStore(rules.subscribe, rules.get)
  /** A switch for everyone can be taken back with one tap. In the sheet of a person the switch itself is as near. */
  async function change(body) {
    try {
      const undo = await rules.change(id, body)
      if (body.switch && !id) setToast({ message: changedText(body), undo: () => rules.change(id, undo).catch(warn) })
    } catch (error) {
      warn(error)
    }
  }
  return { ...state, change, same: () => rules.same(id).catch(warn) }
}
