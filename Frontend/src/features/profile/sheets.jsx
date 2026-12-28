import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { CloseButton, Dialog } from '../../components/Dialog.jsx'
import { Avatar } from '../../components/cards.jsx'
import { Empty, IconButton, Segments, Switch } from '../../components/controls.jsx'
import { Field, FormError } from '../../components/fields.jsx'
import { Icon } from '../../components/icons.jsx'
import { uid } from '../../domain/model.js'
import {
  createPerson,
  firstName,
  initials,
  inviteLink,
  personStatus,
  roleNotes,
  roles,
  validEmail,
} from '../../domain/people.js'
import { useAccess } from './useAccess.js'

function CopyButton({ text, label: name, className = 'btn small' }) {
  const [copied, setCopied] = useState(null)
  async function copy() {
    try {
      const value = typeof text === 'function' ? await text() : text
      if (!value) return
      await navigator.clipboard.writeText(value)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }
  return (
    <button type="button" className={className} onClick={copy} aria-live="polite">
      <Icon name={copied ? 'check' : 'copy'} size={19} />
      {copied ? 'Copied' : copied === false ? 'Copy it by hand' : name}
    </button>
  )
}

function Ready({ person }) {
  const { close } = useApp()
  const link = person.link || inviteLink(person)
  return (
    <div className="ready">
      <span className="ready-face pop">
        <Avatar name={initials(person.name)} tint={person.tint} />
        <i>
          <Icon name="check" size={18} weight={2.8} />
        </i>
      </span>
      <h3 className="headline">{firstName(person.name)}’s account is ready</h3>
      <p>Send this link. {firstName(person.name)} picks a password and starts.</p>
      <p className="link-field">
        <Icon name="link" />
        <span>{link}</span>
      </p>
      <div className="buttons">
        <CopyButton text={link} label="Copy link" className="btn primary large" />
        <button type="button" className="btn large" onClick={() => close()}>
          Done
        </button>
      </div>
    </div>
  )
}

export function CreateAccount({ back }) {
  const { accounts } = useApp()
  const [draft, setDraft] = useState({ name: '', email: '', role: roles[0] })
  const [message, setMessage] = useState('')
  const [created, setCreated] = useState(null)
  const change = (patch) => {
    setDraft({ ...draft, ...patch })
    setMessage('')
  }
  async function submit(event) {
    event.preventDefault()
    if (!draft.name.trim()) return setMessage('Enter their name.')
    if (!validEmail(draft.email)) return setMessage('Enter an email like name@example.com.')
    if (accounts.people.some((person) => person.email.toLowerCase() === draft.email.trim().toLowerCase()))
      return setMessage('Someone already uses that email.')
    if (accounts.online) {
      try {
        setCreated(await accounts.invite(draft))
      } catch (e) {
        setMessage(e.message)
      }
      return
    }
    const person = createPerson(accounts.people, uid(), draft)
    accounts.update({ people: [...accounts.people, person] })
    setCreated(person)
  }
  return (
    <Dialog title={created ? 'Account ready' : 'Create account'} back={back}>
      {created ? (
        <Ready person={created} />
      ) : (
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
          <Field label="Email">
            <input
              type="email"
              value={draft.email}
              maxLength={120}
              autoComplete="off"
              onChange={(event) => change({ email: event.target.value })}
            />
          </Field>
          <Segments label="Role" values={roles} value={draft.role} select={(role) => change({ role })} />
          <p>{roleNotes[draft.role]}</p>
          <FormError>{message}</FormError>
          <button className="btn primary large">Create account</button>
        </form>
      )}
    </Dialog>
  )
}

export function PersonSheet({ modal, back }) {
  const { accounts } = useApp()
  const { error } = useApp()
  const toggle = useAccess()
  const [sent, setSent] = useState(false)
  const person = accounts.people.find((item) => item.id === modal.id)
  if (!person)
    return (
      <Dialog title="Person" back={back}>
        <Empty icon="user">This account is gone.</Empty>
      </Dialog>
    )
  const name = firstName(person.name)
  const setRole = (role) => accounts.online
    ? accounts.manage(person, 'role', { role })
    : accounts.update({ people: accounts.people.map((item) => (item.id === person.id ? { ...item, role } : item)) })
  return (
    <Dialog
      title={person.name}
      header={
        <header className="sheet-head bill-head">
          <Avatar name={initials(person.name)} tint={person.tint} off={!person.on} />
          <span className="row-text">
            <strong className="heading">{person.name}</strong>
            <small className="sub">{person.on ? personStatus(person) : person.email}</small>
          </span>
          <CloseButton back={back} />
        </header>
      }
    >
      <div className="form">
        <div>
          <div className="row">
            <span className="tile">
              <Icon name="lock" />
            </span>
            <span className="row-text">
              <strong>Can sign in</strong>
              <small>{person.on ? 'On' : `Off. Nothing ${name} saved is lost`}</small>
            </span>
            <Switch on={person.on} label={name + ' can sign in'} change={() => toggle(person)} />
          </div>
          <div className="row">
            <span className="tile">
              <Icon name="link" />
            </span>
            <span className="row-text">
              <strong>New sign-in link</strong>
              <small>If {name} forgets the password</small>
            </span>
            {!accounts.online ? <CopyButton text={inviteLink(person)} label="Copy" /> : person.invited ? (
              <CopyButton text={async () => (await accounts.manage(person, 'invitations'))?.link} label="Copy" />
            ) : (
              <button className="btn small" type="button" onClick={async () => {
                if (await accounts.manage(person, 'recovery')) setSent(true)
              }}>{sent ? 'Sent' : 'Send'}</button>
            )}
          </div>
        </div>
        <FormError>{error}</FormError>
        <Segments label="Role" values={roles} value={person.role} select={setRole} />
        <p>An admin can also create accounts. Neither can see another person’s money.</p>
      </div>
    </Dialog>
  )
}

export function EditMe() {
  const { accounts, close, open, setToast } = useApp()
  const [draft, setDraft] = useState(accounts.me)
  const [message, setMessage] = useState('')
  const change = (patch) => {
    setDraft({ ...draft, ...patch })
    setMessage('')
  }
  async function submit(event) {
    event.preventDefault()
    if (!draft.name.trim()) return setMessage('Enter your name.')
    if (!validEmail(draft.email)) return setMessage('Enter an email like name@example.com.')
    if (accounts.online) {
      try {
        if (!await accounts.edit(draft)) return
      } catch (e) {
        return setMessage(e.message)
      }
    } else accounts.update({ me: { ...draft, name: draft.name.trim(), email: draft.email.trim(), phone: draft.phone.trim() } })
    setToast({ message: 'Your details are saved.' })
    close()
  }
  return (
    <form className="form" noValidate onSubmit={submit}>
      <Field label="Name">
        <input data-focus="" value={draft.name} maxLength={60} onChange={(event) => change({ name: event.target.value })} />
      </Field>
      <Field label="Email">
        <input type="email" value={draft.email} maxLength={120} onChange={(event) => change({ email: event.target.value })} />
      </Field>
      <Field label="Phone">
        <input type="tel" value={draft.phone} maxLength={20} onChange={(event) => change({ phone: event.target.value })} />
      </Field>
      <button type="button" className="choice" onClick={() => open('salary')}>
        Change payday or salary
        <Icon name="right" />
      </button>
      <FormError>{message}</FormError>
      <button className="btn primary large">Save</button>
    </form>
  )
}

const strengthNames = ['Too short', 'Good. Longer is stronger.', 'Strong', 'Very strong']
const strength = (text) => (text.length < 8 ? 0 : text.length < 12 ? 1 : text.length < 16 ? 2 : 3)

// The connected form reuses the password field to confirm the current credential.
export function PasswordForm() {
  const { accounts, close, setToast } = useApp()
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
        if (accounts.online) {
          if (!next) {
            setNext(text)
            setText('')
            show(false)
            return
          }
          try {
            await accounts.password(next, text)
          } catch (e) {
            setMessage(e.message)
          }
          return
        }
        setToast({ message: 'Sample only. No password was saved.' })
        close()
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
        <IconButton icon={shown ? 'eyeOff' : 'eye'} label={shown ? 'Hide password' : 'Show password'} onClick={() => show(!shown)} />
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
        {accounts.online ? (message || 'Confirm your current password to sign out of all devices.') : 'Accounts are a sample for now, so this is not saved anywhere.'}
      </p>
      <button className="btn primary large" disabled={!level}>
        {accounts.online && !next ? 'Continue' : 'Change password'}
      </button>
    </form>
  )
}
