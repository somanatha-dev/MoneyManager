// What an admin changes about one person, each in a sheet of its own.
import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { useTask } from '../../app/hooks.js'
import { Field, FormError } from '../../components/fields.jsx'
import { allowText, forgotText, lostText, moveHint } from '../../domain/moving.js'
import { can, firstName, keptFor, personProblem, showMobile } from '../../domain/people.js'
import { Given, OwnPassword } from './Given.jsx'
import { Waiting } from './PersonSheet.jsx'

/** The person a sheet is about. They may be gone by now, so the last one that was there stays on screen. */
function usePerson({ id }) {
  const { accounts } = useApp()
  const now = accounts.people.find((item) => item.id === id)
  const [first] = useState(now)
  return now ?? first
}

export function PersonDetails({ modal }) {
  const { accounts, close, setToast } = useApp()
  const person = usePerson(modal)
  const [draft, setDraft] = useState({ ...person, phone: showMobile(person.phone) })
  const { busy, message, setMessage, run } = useTask()
  const mayMove = can(accounts.me, person, 'email')
  const change = (patch) => {
    setDraft({ ...draft, ...patch })
    setMessage('')
  }
  function submit(event) {
    event.preventDefault()
    const others = accounts.people.filter(({ id }) => id !== person.id)
    const problem = personProblem(draft, others)
    if (problem) return setMessage(problem)
    const { name, phone, email } = draft
    run(async () => {
      const { moving } = (await accounts.update(person, { name, phone, ...(mayMove ? { email } : {}) })).person
      setToast({
        message:
          moving && moving.email !== person.moving?.email
            ? `Saved. The new address waits for a yes from ${firstName(name)}.`
            : `${firstName(name)}’s details are saved.`,
      })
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
          autoComplete="off"
          onChange={(event) => change({ name: event.target.value })}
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
      <Field label="Email" hint={mayMove ? moveHint(person) : 'Only the super admin can change it.'}>
        <input
          type="email"
          value={draft.email}
          maxLength={120}
          autoComplete="off"
          readOnly={!mayMove}
          onChange={(event) => change({ email: event.target.value })}
        />
      </Field>
      <FormError>{message}</FormError>
      <button className="btn primary large" disabled={busy}>
        {busy ? 'Saving' : 'Save'}
      </button>
    </form>
  )
}

/** Once somebody uses their account, only they can choose a password. This says how. */
function Forgotten({ person }) {
  const { accounts, close, setToast } = useApp()
  const { busy, message, run } = useTask()
  const { verified, moving, email } = person
  const allow = () =>
    run(async () => {
      await accounts.setAddress(person, email)
      setToast({ message: `This waits for a yes from ${firstName(person.name)}.` })
      close()
    })
  const mayAllow = !verified && !moving && can(accounts.me, person, 'address')
  return (
    <div className="form">
      <p>{forgotText(person)}</p>
      {moving && <Waiting person={person} />}
      {verified && !moving && <p>{lostText(person)}</p>}
      {mayAllow && <p>{allowText(person)}</p>}
      <FormError>{message}</FormError>
      {mayAllow ? (
        <button type="button" className="btn primary large" disabled={busy} onClick={allow}>
          {busy ? 'Saving' : 'Let codes go there'}
        </button>
      ) : (
        <button type="button" className="btn primary large" data-focus="" onClick={() => close()}>
          Done
        </button>
      )}
    </div>
  )
}

export function PersonPassword({ modal }) {
  const person = usePerson(modal)
  // Whoever signs in for the first time while this is open must not turn a new password into something else.
  const [isNew] = useState(!!person.invited)
  return isNew ? <NewPassword person={person} /> : <Forgotten person={person} />
}

function NewPassword({ person }) {
  const { accounts } = useApp()
  const name = firstName(person.name)
  const [password, setPassword] = useState(null)
  const [given, setGiven] = useState('')
  const { busy, message, setMessage, run } = useTask()
  function submit(event) {
    event.preventDefault()
    if (password !== null && password.length < 8) return setMessage('Use at least eight characters.')
    run(async () => setGiven(await accounts.givePassword(person, password)))
  }
  if (given) return <Given person={person} password={given} title={name + ' has a new password'} />
  return (
    <form className="form" noValidate onSubmit={submit}>
      <p>
        The first password stops working. {name} chooses their own when they sign in with the new one. From then on
        nobody else can change it.
      </p>
      <OwnPassword
        value={password}
        change={(text) => {
          setPassword(text)
          setMessage('')
        }}
      />
      <FormError>{message}</FormError>
      <button className="btn primary large" disabled={busy}>
        {busy ? 'Working on it' : password === null ? 'Make a new password' : 'Set this password'}
      </button>
    </form>
  )
}

export function RemovePerson({ modal }) {
  const { accounts, close, setToast } = useApp()
  const person = usePerson(modal)
  const name = firstName(person.name)
  // The person can be deleted by the button here, which must not turn it into the next question.
  const [forGood] = useState(!!person.erasedOn)
  const { busy, message, run } = useTask()
  const remove = () =>
    run(async () => {
      if (forGood) await accounts.erase(person)
      else await accounts.remove(person)
      const undo = async () => {
        await accounts.bringBack(person).then(
          () => setToast({ message: name + '’s account is back.' }),
          (error) => setToast({ message: error.message, problem: true })
        )
      }
      setToast(forGood ? { message: 'Everything is erased.' } : { message: name + '’s account is deleted.', undo })
      close(2)
    })
  return (
    <div className="form">
      <p>
        {forGood
          ? `This erases ${name}’s account and every entry in it, now and for good. Nobody can bring it back.`
          : `${name} is signed out and can’t sign in any more. You can restore the account for ${keptFor} days. After that it is erased with everything in it.`}
      </p>
      <FormError>{message}</FormError>
      <div className="buttons">
        <button type="button" className="btn large" data-focus="" onClick={() => close()}>
          Keep it
        </button>
        <button type="button" className="btn large danger" disabled={busy} onClick={remove}>
          {forGood ? 'Erase for good' : 'Delete account'}
        </button>
      </div>
    </div>
  )
}
