// Your own details and password.
import { useEffect, useState } from 'react'
import { useApp } from '../../app/context.js'
import { useTask } from '../../app/hooks.js'
import { IconButton } from '../../components/controls.jsx'
import { Field, FormError } from '../../components/fields.jsx'
import { Icon } from '../../components/icons.jsx'
import { mobile, showMobile, validEmail } from '../../domain/people.js'

export function EditMe() {
  const { accounts, close, open, setToast } = useApp()
  const [draft, setDraft] = useState({ ...accounts.me, phone: showMobile(accounts.me.phone) })
  const { busy, message, setMessage, run } = useTask()
  const change = (patch) => {
    setDraft({ ...draft, ...patch })
    setMessage('')
  }
  function submit(event) {
    event.preventDefault()
    if (!draft.name.trim()) return setMessage('Enter your name.')
    if (!validEmail(draft.email)) return setMessage('Enter an email like name@example.com.')
    if (draft.phone.trim() && !mobile(draft.phone)) return setMessage('Enter a mobile number with ten digits.')
    run(async () => {
      if (!(await accounts.edit(draft))) return
      setToast({ message: 'Your details are saved.' })
      close()
    })
  }
  return (
    <form className="form" noValidate onSubmit={submit}>
      <Field label="Name">
        <input
          data-focus=""
          value={draft.name}
          maxLength={60}
          onChange={(event) => change({ name: event.target.value })}
        />
      </Field>
      <Field label="Email" hint="A code goes here if you forget your password.">
        <input
          type="email"
          value={draft.email}
          maxLength={120}
          onChange={(event) => change({ email: event.target.value })}
        />
      </Field>
      <Field label="Mobile number" hint="You can leave it empty.">
        <input
          type="tel"
          value={draft.phone}
          maxLength={20}
          autoComplete="tel"
          placeholder="98765 43210"
          onChange={(event) => change({ phone: event.target.value })}
        />
      </Field>
      <button type="button" className="choice" onClick={() => open('salary')}>
        Change payday or salary
        <Icon name="right" />
      </button>
      <FormError>{message}</FormError>
      <button className="btn primary large" disabled={busy}>
        {busy ? 'Saving' : 'Save'}
      </button>
    </form>
  )
}

/** Asked when a password was typed too long ago for what comes next. `done` hears whether it is the same person. */
export function ConfirmMe({ modal: { done } }) {
  const { accounts, close } = useApp()
  const [password, setPassword] = useState('')
  const { busy, message, setMessage, run } = useTask()
  useEffect(() => () => done(false), [done])
  function submit(event) {
    event.preventDefault()
    run(async () => {
      await accounts.confirm(password)
      done(true)
      close()
    })
  }
  return (
    <form className="form" onSubmit={submit}>
      <p>It has been a while since you signed in, and this needs your password.</p>
      <Field label="Password">
        <input
          data-focus=""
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
      <button className="btn primary large" disabled={busy || !password}>
        {busy ? 'Checking' : 'Continue'}
      </button>
    </form>
  )
}

/** Proves that the address in the account is really theirs, with a link that is sent to it. */
export function ConfirmEmail() {
  const { accounts } = useApp()
  const { email } = accounts.me
  const [password, setPassword] = useState('')
  const [sent, setSent] = useState(false)
  const { busy, message, setMessage, run } = useTask()
  function submit(event) {
    event.preventDefault()
    run(async () => {
      await accounts.confirmEmail(password)
      setSent(true)
    })
  }
  if (sent)
    return (
      <div className="form">
        <p role="status">
          The link is on its way to {email}. Open it within 20 minutes, and look into the spam folder too.
        </p>
      </div>
    )
  return (
    <form className="form" onSubmit={submit}>
      <p>We send a link to {email}. Once you have opened it, a code can go there if you ever forget your password.</p>
      <Field label="Current password">
        <input
          data-focus=""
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
      <button className="btn primary large" disabled={busy || !password}>
        {busy ? 'Sending' : 'Send the link'}
      </button>
    </form>
  )
}

const strengthNames = ['Too short', 'Good. Longer is stronger.', 'Strong', 'Very strong']
const strength = (text) => (text.length < 8 ? 0 : text.length < 12 ? 1 : text.length < 16 ? 2 : 3)

// The same field first takes the new password, and then the current one to confirm it.
export function PasswordForm() {
  const { accounts } = useApp()
  const [next, setNext] = useState('')
  const [message, setMessage] = useState('')
  const [text, setText] = useState('')
  const [shown, show] = useState(false)
  const level = strength(text)
  return (
    <form
      className="form"
      onSubmit={async (event) => {
        event.preventDefault()
        if (!level) return
        if (!next) {
          setNext(text)
          setText('')
          return show(false)
        }
        try {
          await accounts.password(next, text)
        } catch (error) {
          setMessage(error.message)
        }
      }}
    >
      <div className="password-field">
        <Field label={next ? 'Current password' : 'New password'}>
          <input
            data-focus=""
            type={shown ? 'text' : 'password'}
            value={text}
            maxLength={128}
            autoComplete="off"
            onChange={(event) => setText(event.target.value)}
          />
        </Field>
        <IconButton
          icon={shown ? 'eyeOff' : 'eye'}
          label={shown ? 'Hide password' : 'Show password'}
          onClick={() => show(!shown)}
        />
      </div>
      <div className="strength" data-level={text ? level + 1 : 0} aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
      </div>
      <p role="status">{text ? strengthNames[level] : 'Use 8 letters or more.'}</p>
      <p className="note">
        <Icon name="info" size={18} />
        {message || 'Confirm your current password to sign out of all devices.'}
      </p>
      <button className="btn primary large" disabled={!level}>
        {next ? 'Change password' : 'Continue'}
      </button>
    </form>
  )
}
