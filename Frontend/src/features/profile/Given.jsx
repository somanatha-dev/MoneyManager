import { useApp } from '../../app/context.js'
import { Avatar } from '../../components/cards.jsx'
import { Field } from '../../components/fields.jsx'
import { Icon } from '../../components/icons.jsx'
import { firstName, givenText, initials } from '../../domain/people.js'
import { CopyButton } from './CopyButton.jsx'

/** The password someone was given. The server only keeps a scrambled form of it, so this is the one time it shows. */
export function Given({ person, password, title }) {
  const { close } = useApp()
  const name = firstName(person.name)
  return (
    <div className="ready">
      <span className="ready-face pop">
        <Avatar name={initials(person.name)} tint={person.tint} />
        <i>
          <Icon name="check" size={18} weight={2.8} />
        </i>
      </span>
      <h3 className="headline">{title}</h3>
      <p>
        Give these to {name}. The password is shown only now, and {name} replaces it with their own when they sign in.
      </p>
      <dl className="given">
        <div>
          <dt>Email</dt>
          <dd>{person.email}</dd>
        </div>
        <div>
          <dt>Password</dt>
          <dd>{password}</dd>
        </div>
      </dl>
      <div className="buttons">
        <CopyButton text={givenText(person, password)} className="btn primary large">
          Copy both
        </CopyButton>
        <button type="button" className="btn large" onClick={() => close()}>
          Done
        </button>
      </div>
    </div>
  )
}

/** A password can be made up, which is safer, or typed. */
export function OwnPassword({ value, change }) {
  return value === null ? (
    <button type="button" className="text-button" onClick={() => change('')}>
      <Icon name="key" size={18} />
      Type the password myself
    </button>
  ) : (
    <Field label="Password">
      <input
        type="text"
        value={value}
        maxLength={128}
        autoFocus
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        placeholder="At least 8 characters"
        onChange={(event) => change(event.target.value)}
      />
    </Field>
  )
}
