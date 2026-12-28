import { useApp } from '../../app/context.js'
import { firstName, initials } from '../../domain/people.js'
import { Ring } from './Ring.jsx'

// Shown after "Sign out". There is no server yet, so signing in only comes back to the app.
export function SignedOut() {
  const { accounts } = useApp()
  const name = accounts.me.name
  return (
    <main className="signed-out">
      <Ring>{initials(name).charAt(0)}</Ring>
      <h1 className="title">See you soon, {firstName(name)}</h1>
      <p>Your money stays on this device.</p>
      <button type="button" className="btn large" autoFocus onClick={() => accounts.setSignedOut(false)}>
        Sign in again
      </button>
    </main>
  )
}
