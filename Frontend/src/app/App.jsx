import { useSyncExternalStore } from 'react'
import { isControl } from '../domain/people.js'
import { Control } from './Control.jsx'
import { Ledger } from './Ledger.jsx'
import { account, shown } from './session.js'

/** Money, or the super admin page. An account opens one of them, and never both. */
export function App() {
  const { me, db } = useSyncExternalStore(account.subscribe, shown)
  return isControl(me, db) ? <Control /> : <Ledger />
}
