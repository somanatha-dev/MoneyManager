import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { useTask } from '../../app/hooks.js'
import { sendAll, separate } from '../../app/session.js'
import { addOne, goTo, isFull, useSeveral } from '../../app/several.js'
import { Field, FormError } from '../../components/fields.jsx'
import { Icon } from '../../components/icons.jsx'
import { withPassword } from '../../domain/account.js'
import { apartAction, apartNote, apartProblem, apartText, apartTitle } from '../../domain/control.js'
import { addShort, addTitle, aliasHint, circlesTitle, lineOf } from '../../domain/several.js'
import { Circle } from './Circle.jsx'

/** The accounts in this browser. One press opens another, and nobody has to sign out. */
export function Accounts() {
  const { accounts, setToast } = useApp()
  const list = useSeveral()
  const { me } = accounts
  async function open(id, circle) {
    try {
      await sendAll()
      goTo(id, circle)
    } catch (error) {
      setToast({ message: error.message, problem: true })
    }
  }
  return (
    <section className="card accounts">
      <h2 className="heading">{circlesTitle(list)}</h2>
      <ul>
        {list.map((item) => {
          const on = item.id === me.id
          const line = on ? 'Open now' : lineOf(item)
          return (
            <li key={item.id}>
              <button
                type="button"
                aria-current={on || undefined}
                disabled={on}
                aria-label={on ? item.name + ', open now' : ['Switch to ' + item.name, line].filter(Boolean).join(', ')}
                onClick={(event) => open(item.id, event.currentTarget.firstElementChild)}
              >
                <Circle item={item} />
                <strong>{item.name}</strong>
                <small>{line}</small>
              </button>
            </li>
          )
        })}
        {!isFull() && (
          <li>
            <button type="button" aria-label={addTitle} onClick={addOne}>
              <span className="circle plus">
                <Icon name="plus" size={25} />
              </span>
              <strong>{addShort}</strong>
            </button>
          </li>
        )}
      </ul>
    </section>
  )
}

/** For a super admin from before version 3, whose money is still in the same account. */
export function Separate() {
  const { open } = useApp()
  return (
    <section className="card apart">
      <h2 className="heading">{apartTitle}</h2>
      <p className="sub">{apartText}</p>
      <button type="button" className="btn primary large" onClick={() => open('separate')}>
        <Icon name="userPlus" />
        {apartAction}
      </button>
    </section>
  )
}

/** Gives the money of the super admin an account of its own. Afterwards both are in this browser. */
export function SeparateForm() {
  const { accounts, confirm } = useApp()
  const { me } = accounts
  const [draft, setDraft] = useState({ name: me.name, email: '', password: '' })
  const { busy, message, setMessage, run } = useTask()
  const field = (name) => ({
    value: draft[name],
    onChange(event) {
      setDraft({ ...draft, [name]: event.target.value })
      setMessage('')
    },
  })
  function submit(event) {
    event.preventDefault()
    const problem = apartProblem(draft, me)
    if (problem) return setMessage(problem)
    const input = { ...draft, name: draft.name.trim(), email: draft.email.trim().toLowerCase() }
    run(() => withPassword(() => separate(input), confirm))
  }
  return (
    <form className="form" noValidate onSubmit={submit}>
      <p className="sub">{apartNote(me.email)}</p>
      <Field label="Name">
        <input maxLength={60} {...field('name')} />
      </Field>
      <Field label="Email for your own account" hint={aliasHint(me.email, 'money')}>
        <input
          type="email"
          data-focus=""
          maxLength={120}
          placeholder="name@example.com"
          autoComplete="off"
          {...field('email')}
        />
      </Field>
      <Field label="Password for it" hint="At least eight characters, and not the one of the super admin.">
        <input type="password" maxLength={128} autoComplete="new-password" {...field('password')} />
      </Field>
      <FormError>{message}</FormError>
      <button className="btn primary large" disabled={busy}>
        {busy ? 'Creating' : apartAction}
      </button>
    </form>
  )
}
