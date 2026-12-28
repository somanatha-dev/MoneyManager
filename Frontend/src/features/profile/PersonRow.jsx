import { useApp } from '../../app/context.js'
import { Avatar } from '../../components/cards.jsx'
import { Switch } from '../../components/controls.jsx'
import { Icon } from '../../components/icons.jsx'
import { initials, personStatus } from '../../domain/people.js'
import { useAccess } from './useAccess.js'

export function PersonRow({ person }) {
  const { open } = useApp()
  const toggle = useAccess()
  return (
    <div className="row person">
      <button type="button" className="row-main" onClick={() => open('person', { id: person.id })}>
        <Avatar name={initials(person.name)} tint={person.tint} off={!person.on} />
        <span className="row-text">
          <strong>{person.name}</strong>
          <small>{personStatus(person)}</small>
        </span>
      </button>
      <Switch on={person.on} label={person.name + ' can sign in'} change={() => toggle(person)} />
    </div>
  )
}

export function Faces({ people }) {
  return (
    <span className="faces">
      {people.slice(0, 5).map((person) => (
        <Avatar key={person.id} name={initials(person.name)} tint={person.tint} off={!person.on} />
      ))}
    </span>
  )
}

export function PrivacyNote() {
  return (
    <p className="privacy-note">
      <Icon name="shield" size={21} />
      <span>You decide who can sign in. Their entries and balances stay private to them.</span>
    </p>
  )
}
