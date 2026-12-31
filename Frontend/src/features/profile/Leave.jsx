import { useEffect, useState } from 'react'
import { useApp } from '../../app/context.js'
import { useTask } from '../../app/hooks.js'
import { Field, FormError } from '../../components/fields.jsx'
import { Icon } from '../../components/icons.jsx'
import { codeNote, leavingNotes, superNote } from '../../domain/leaving.js'
import { isSuper } from '../../domain/people.js'

/** Deletes their own account. What happens then stands above the password, so that nobody is surprised. */
export function Leave() {
  const { accounts, started, open } = useApp()
  const [password, setPassword] = useState('')
  const [step, setStep] = useState(null)
  const { busy, message, setMessage, run } = useTask()
  // Afterwards the sign-in page opens by itself.
  const leave = (code) => run(async () => setStep((await accounts.leave(password, code)) ?? null))

  if (isSuper(accounts.me)) return <p className="form">{superNote}</p>
  if (step) return <LastStep step={step} leave={leave} busy={busy} message={message} setMessage={setMessage} />
  return (
    <form
      className="form"
      onSubmit={(event) => {
        event.preventDefault()
        leave()
      }}
    >
      {leavingNotes.map(({ icon, text }) => (
        <section className="promise" key={icon}>
          <span className="tile">
            <Icon name={icon} />
          </span>
          <p>{text}</p>
        </section>
      ))}
      {started && (
        <button type="button" className="btn large" onClick={() => open('backup')}>
          <Icon name="download" />
          Save a backup first
        </button>
      )}
      <Field label="Password">
        <input
          type="password"
          value={password}
          maxLength={128}
          autoComplete="current-password"
          onChange={(event) => {
            setPassword(event.target.value)
            setMessage('')
          }}
        />
      </Field>
      <FormError>{message}</FormError>
      <button className="btn danger large" disabled={busy || !password}>
        {busy ? 'Working on it' : 'Delete my account'}
      </button>
    </form>
  )
}

/** Whoever needs a code to sign in needs one for this too. */
function LastStep({ step, leave, busy, message, setMessage }) {
  const [code, setCode] = useState('')
  const [canAsk, setCanAsk] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setCanAsk(true), step.wait * 1000)
    return () => {
      clearTimeout(timer)
      setCanAsk(false)
    }
  }, [step])
  return (
    <form
      className="form"
      onSubmit={(event) => {
        event.preventDefault()
        leave(code)
      }}
    >
      <p role="status">{codeNote(step)}</p>
      <Field label="Code">
        <input
          data-focus=""
          value={code}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          placeholder="000000"
          onChange={(event) => {
            setCode(event.target.value.replace(/\D/g, ''))
            setMessage('')
          }}
        />
      </Field>
      <FormError>{message}</FormError>
      <button className="btn danger large" disabled={busy || code.length !== 6}>
        {busy ? 'Working on it' : 'Delete my account'}
      </button>
      <button type="button" className="btn large" disabled={busy || !canAsk} onClick={() => leave()}>
        Send a new code
      </button>
    </form>
  )
}
