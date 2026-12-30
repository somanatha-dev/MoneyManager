import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { useTask } from '../../app/hooks.js'
import { Dialog } from '../../components/Dialog.jsx'
import { Segments } from '../../components/controls.jsx'
import { Field, FormError } from '../../components/fields.jsx'
import { firstName, personProblem, roleNotes, rolesFor } from '../../domain/people.js'
import { Given, OwnPassword } from './Given.jsx'

export function CreateAccount({ back }) {
  const { accounts } = useApp()
  const choices = rolesFor(accounts.me)
  const [draft, setDraft] = useState({ name: '', email: '', phone: '', role: choices[0] })
  const [password, setPassword] = useState(null)
  const [made, setMade] = useState(null)
  const { busy, message, setMessage, run } = useTask()
  const change = (patch) => {
    setDraft({ ...draft, ...patch })
    setMessage('')
  }
  function submit(event) {
    event.preventDefault()
    const problem = personProblem(draft, accounts.people, password)
    if (problem) return setMessage(problem)
    run(async () => setMade(await accounts.create({ ...draft, ...(password ? { password } : {}) })))
  }
  if (made)
    return (
      <Dialog title="Account ready" back={back}>
        <Given {...made} title={firstName(made.person.name) + '’s account is ready'} />
      </Dialog>
    )
  return (
    <Dialog title="Create account" back={back}>
      <form className="form" noValidate onSubmit={submit}>
        <Field label="Name">
          <input
            data-focus=""
            value={draft.name}
            maxLength={60}
            autoComplete="off"
            onChange={(event) => change({ name: event.target.value })}
          />
        </Field>
        <Field label="Email" hint="They sign in with it, and a code goes there if they forget their password.">
          <input
            type="email"
            value={draft.email}
            maxLength={120}
            autoComplete="off"
            onChange={(event) => change({ email: event.target.value })}
          />
        </Field>
        <Field label="Mobile number" hint="You can leave it empty.">
          <input
            type="tel"
            value={draft.phone}
            maxLength={20}
            autoComplete="off"
            placeholder="98765 43210"
            onChange={(event) => change({ phone: event.target.value })}
          />
        </Field>
        {choices.length > 1 && (
          <>
            <Segments label="Role" values={choices} value={draft.role} select={(role) => change({ role })} />
            <p>{roleNotes[draft.role]}</p>
          </>
        )}
        <OwnPassword
          value={password}
          change={(text) => {
            setPassword(text)
            setMessage('')
          }}
        />
        <FormError>{message}</FormError>
        <button className="btn primary large" disabled={busy}>
          {busy ? 'Creating' : 'Create account'}
        </button>
      </form>
    </Dialog>
  )
}
