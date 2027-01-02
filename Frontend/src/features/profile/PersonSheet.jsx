import { useApp } from '../../app/context.js'
import { useTask } from '../../app/hooks.js'
import { CloseButton, Dialog } from '../../components/Dialog.jsx'
import { Avatar } from '../../components/cards.jsx'
import { Empty } from '../../components/controls.jsx'
import { FormError } from '../../components/fields.jsx'
import { Icon } from '../../components/icons.jsx'
import { label } from '../../domain/model.js'
import { waitingText, waitingTitle } from '../../domain/moving.js'
import { lastUse } from '../../domain/overview.js'
import { firstName, initials, personHint, personStatus, showMobile, stoppedTitle } from '../../domain/people.js'
import { rulesText } from '../../domain/rules.js'
import { liftWords, reviewLine, stoppedText, stoppedToast } from '../../domain/stopped.js'
import { useRules } from '../control/useRules.js'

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
    </div>
  )
}

/** Somebody who cannot use the account for a while, and what they wrote about it. */
function Stopped({ person }) {
  const { accounts, open, setToast } = useApp()
  const { busy, message, run } = useTask()
  const { stopped } = person
  return (
    <div className="waits">
      <strong>{stoppedTitle(stopped)}</strong>
      <p>{stoppedText(stopped, person.name)}</p>
      {stopped.review && (
        <blockquote>
          <small>{reviewLine(person)}</small>
          <p>{stopped.review.text}</p>
        </blockquote>
      )}
      <FormError>{message}</FormError>
      <div className="buttons">
        <button
          type="button"
          className="btn small"
          disabled={busy}
          onClick={() =>
            run(async () => {
              await accounts.lift(person)
              setToast({ message: stoppedToast(person.name, {}) })
            })
          }
        >
          {liftWords[stopped.kind]}
        </button>
        {stopped.kind === 'suspended' && (
          <button type="button" className="btn small" onClick={() => open('stopPerson', { id: person.id })}>
            Change
          </button>
        )}
      </div>
    </div>
  )
}

function Controls({ person }) {
  const { accounts, open, setToast, today } = useApp()
  const { own } = useRules(person.id)
  const { busy, message, run } = useTask()
  const name = firstName(person.name)
  const to = (kind) => () => open(kind, { id: person.id })
  const hint = personHint(person)
  const use = lastUse(person, today)
  return (
    <div className="form">
      {person.stopped && <Stopped person={person} />}
      {person.moving && <Waiting person={person} />}
      {hint && !person.moving && (
        <p className="note">
          <Icon name="info" size={18} />
          <span>{hint}</span>
        </p>
      )}
      <div>
        {use && <Action icon="activity" name={use.title} text={use.text} />}
        <Action
          icon="sliders"
          name="Limits and switches"
          text={rulesText(own[person.id], today) || 'The same as everyone'}
          onClick={to('personRules')}
        />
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
        {!person.stopped && (
          <Action
            icon="pause"
            name="Suspend or lock"
            text="When rules are broken, or a phone is stolen"
            onClick={to('stopPerson')}
          />
        )}
        <Action icon="clock" name="Changes" text="What was done with this account" onClick={to('history')} />
      </div>
      <FormError>{message}</FormError>
      <div className="start-other">
        <button type="button" className="text-button danger-text" onClick={to('removePerson')}>
          <Icon name="trash" size={18} />
          Delete account
        </button>
      </div>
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
