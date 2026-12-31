import { useApp } from '../../app/context.js'
import { useTask } from '../../app/hooks.js'
import { CloseButton, Dialog } from '../../components/Dialog.jsx'
import { Avatar } from '../../components/cards.jsx'
import { Empty, Segments, Switch } from '../../components/controls.jsx'
import { FormError } from '../../components/fields.jsx'
import { Icon } from '../../components/icons.jsx'
import { label } from '../../domain/model.js'
import { waitingText, waitingTitle } from '../../domain/moving.js'
import {
  can,
  firstName,
  initials,
  personHint,
  personStatus,
  roleNotes,
  rolesFor,
  showMobile,
} from '../../domain/people.js'
import { useAccess } from './useAccess.js'

function Action({ icon, name, text, onClick, children }) {
  const inside = (
    <>
      <span className="tile">
        <Icon name={icon} />
      </span>
      <span className="row-text">
        <strong>{name}</strong>
        <small>{text}</small>
      </span>
    </>
  )
  return (
    <div className="row">
      {onClick ? (
        <button type="button" className="row-main" onClick={onClick}>
          {inside}
          <Icon name="right" size={19} />
        </button>
      ) : (
        inside
      )}
      {children}
    </div>
  )
}

/** Closed, but everything is still there for a while. */
function Deleted({ person }) {
  const { accounts, open, close, setToast } = useApp()
  const { busy, message, run } = useTask()
  const name = firstName(person.name)
  return (
    <div className="form">
      <p>
        {name}’s account is deleted. Everything in it is kept until{' '}
        {label(person.erasedOn, { day: 'numeric', month: 'long' })}, and then erased for good.
      </p>
      <FormError>{message}</FormError>
      <button
        type="button"
        className="btn primary large"
        disabled={busy}
        onClick={() =>
          run(async () => {
            await accounts.bringBack(person)
            setToast({ message: name + '’s account is back.' })
            close()
          })
        }
      >
        <Icon name="repeat" />
        Restore account
      </button>
      <button type="button" className="btn large danger" onClick={() => open('removePerson', { id: person.id })}>
        Erase it now
      </button>
    </div>
  )
}

/** A new address that the owner has not answered yet. */
export function Waiting({ person }) {
  const { accounts, setToast } = useApp()
  const { busy, message, run } = useTask()
  return (
    <div className="waits">
      <small>{waitingTitle(person)}</small>
      <strong>{person.moving.email}</strong>
      <p>{waitingText(person)}</p>
      <FormError>{message}</FormError>
      {can(accounts.me, person, 'keepAddress') && (
        <button
          type="button"
          className="btn small"
          disabled={busy}
          onClick={() =>
            run(async () => {
              await accounts.keepAddress(person)
              setToast({ message: `${firstName(person.name)}’s address stays ${person.email}.` })
            })
          }
        >
          Take back
        </button>
      )}
    </div>
  )
}

function Controls({ person }) {
  const { accounts, open, setToast } = useApp()
  const { me } = accounts
  const toggle = useAccess()
  const { busy, message, run } = useTask()
  const name = firstName(person.name)
  const to = (kind) => () => open(kind, { id: person.id })
  const hint = personHint(person)
  return (
    <div className="form">
      {person.moving && <Waiting person={person} />}
      {hint && !person.moving && (
        <p className="note">
          <Icon name="info" size={18} />
          <span>{hint}</span>
        </p>
      )}
      <div>
        <Action icon="lock" name="Can sign in" text={person.on ? 'On' : `Off. Nothing ${name} saved is lost`}>
          <Switch on={person.on} label={name + ' can sign in'} change={() => toggle(person)} />
        </Action>
        <Action
          icon="edit"
          name="Details"
          text={showMobile(person.phone) || 'No mobile number yet'}
          onClick={to('personDetails')}
        />
        <Action
          icon="key"
          name={person.invited ? 'New password' : 'Forgotten password'}
          text={person.invited ? 'If the first one got lost' : `Only ${name} can choose a new one`}
          onClick={to('personPassword')}
        />
        {!person.invited && (
          <Action icon="signout" name="Sign out everywhere" text="If a phone is lost or shared">
            <button
              type="button"
              className="btn small"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await accounts.signOutEverywhere(person)
                  setToast({ message: `${name} is signed out on every device.` })
                })
              }
            >
              Sign out
            </button>
          </Action>
        )}
        <Action icon="clock" name="Changes" text="What admins did with this account" onClick={to('history')} />
      </div>
      {can(me, person, 'role') && (
        <>
          <Segments
            label="Role"
            values={rolesFor(me)}
            value={person.role}
            select={(role) => role !== person.role && run(() => accounts.setRole(person, role))}
          />
          <p>{roleNotes[person.role]}</p>
        </>
      )}
      <FormError>{message}</FormError>
      {can(me, person, 'remove') && (
        <div className="start-other">
          <button type="button" className="text-button danger-text" onClick={to('removePerson')}>
            <Icon name="trash" size={18} />
            Delete account
          </button>
        </div>
      )}
    </div>
  )
}

export function PersonSheet({ modal, back }) {
  const { accounts } = useApp()
  const person = accounts.people.find((item) => item.id === modal.id)
  if (!person)
    return (
      <Dialog title="Person" back={back}>
        <Empty icon="user">This account is gone.</Empty>
      </Dialog>
    )
  return (
    <Dialog
      title={person.name}
      header={
        <header className="sheet-head bill-head">
          <Avatar name={initials(person.name)} tint={person.tint} off={!person.on || !!person.erasedOn} />
          <span className="row-text">
            <strong className="heading">{person.name}</strong>
            <small className="sub">{person.on && !person.invited ? personStatus(person) : person.email}</small>
          </span>
          <CloseButton back={back} />
        </header>
      }
    >
      {person.erasedOn ? <Deleted person={person} /> : <Controls person={person} />}
    </Dialog>
  )
}
