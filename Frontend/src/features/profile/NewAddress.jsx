// The super admin entered another email address for this account. Its owner says whether it is theirs.
import { useApp } from '../../app/context.js'
import { useTask } from '../../app/hooks.js'
import { Empty } from '../../components/controls.jsx'
import { FormError } from '../../components/fields.jsx'
import { Icon } from '../../components/icons.jsx'
import { answered, askNote, askShort, askText, askTitle } from '../../domain/moving.js'

/** On top of Home, for as long as there is no answer. */
export function AddressCard() {
  const { accounts, open } = useApp()
  const { me } = accounts
  if (!me.moving) return null
  return (
    <section className="wide card home-banner address-card">
      <div>
        <h2 className="heading">{askTitle(me)}</h2>
        <p className="sub">
          <strong>{me.moving.email}</strong>
          {askShort}
        </p>
      </div>
      <button type="button" className="btn primary large" onClick={() => open('newAddress')}>
        Answer
      </button>
    </section>
  )
}

export function NewAddress() {
  const { accounts, close, setToast } = useApp()
  const { me } = accounts
  const { busy, message, run } = useTask()
  if (!me.moving) return <Empty icon="check">This is settled.</Empty>
  const [who, what] = askText(me)
  const answer = (agree) => () =>
    run(async () => {
      await accounts.address.answer(agree)
      setToast({ message: answered(agree) })
      close()
    })
  return (
    <div className="form">
      <p>{who}</p>
      <dl className="given alone">
        <div>
          <dt>Email</dt>
          <dd>{me.moving.email}</dd>
        </div>
      </dl>
      <p>{what}</p>
      <p className="note">
        <Icon name="info" size={18} />
        <span>{askNote}</span>
      </p>
      <FormError>{message}</FormError>
      <div className="buttons">
        <button type="button" className="btn large" data-focus="" disabled={busy} onClick={answer(false)}>
          No, stop it
        </button>
        <button type="button" className="btn primary large" disabled={busy} onClick={answer(true)}>
          Yes, it’s mine
        </button>
      </div>
    </div>
  )
}
