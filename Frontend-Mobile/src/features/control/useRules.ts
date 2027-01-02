import { useEffect, useSyncExternalStore } from 'react'
import { changedText, type RuleChange } from '@/domain/rules.js'
import { useApp } from '@/state/app'

/** What is switched off or limited: the last answer at once, and a fresh one as soon as it is here. */
export function useRules(id = '') {
  const { accounts, setToast } = useApp()
  const { rules } = accounts
  useEffect(() => {
    void rules.load()
    if (id) void rules.load(id)
  }, [rules, id])
  const state = useSyncExternalStore(rules.subscribe, rules.get)
  const warn = (error: unknown) => setToast({ message: (error as Error).message, problem: true })
  /** A switch for everyone can be taken back with one tap. In the sheet of a person the switch itself is as near. */
  async function change(body: RuleChange) {
    try {
      const undo = await rules.change(id, body)
      if ('switch' in body && !id)
        setToast({ message: changedText(body), undo: () => void rules.change(id, undo).catch(warn) })
    } catch (error) {
      warn(error)
    }
  }
  return { ...state, change, same: () => void rules.same(id).catch(warn) }
}
