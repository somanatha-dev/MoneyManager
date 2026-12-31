import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { Avatar, Standout } from '../../components/cards.jsx'
import { Empty } from '../../components/controls.jsx'
import { Icon } from '../../components/icons.jsx'
import { PageHead } from '../../components/PageHead.jsx'
import { label } from '../../domain/model.js'
import { accessText, initials } from '../../domain/people.js'
import { ControlHead } from '../control/ControlHead.jsx'
import { Faces, PersonRow, PrivacyNote } from './PersonRow.jsx'

/** Someone whose account was deleted, until it is erased. */
function DeletedRow({ person }) {
  const { open } = useApp()
  return (
    <div className="row person">
      <button type="button" className="row-main" onClick={() => open('person', { id: person.id })}>
        <Avatar name={initials(person.name)} tint={person.tint} off />
        <span className="row-text">
          <strong>{person.name}</strong>
          <small>Erased on {label(person.erasedOn, { day: 'numeric', month: 'long' })}</small>
        </span>
        <Icon name="right" size={19} />
      </button>
    </div>
  )
}

function Group({ title, people }) {
  return (
    <section className="card people-list" aria-label={title}>
      <h2 className="heading">
        {title} <span className="sub">{people.length}</span>
      </h2>
      {people.map((person) =>
        person.erasedOn ? <DeletedRow key={person.id} person={person} /> : <PersonRow key={person.id} person={person} />
      )}
    </section>
  )
}

export function People() {
  const { accounts, control, open } = useApp()
  const [query, setQuery] = useState('')
  const people = accounts.people.filter((person) => !person.erasedOn)
  const found = accounts.people.filter((person) =>
    `${person.name} ${person.email} ${person.phone}`.toLowerCase().includes(query.trim().toLowerCase())
  )
  const groups = [
    ['Accounts', found.filter((person) => !person.erasedOn)],
    ['Deleted', found.filter((person) => person.erasedOn)],
  ].filter(([, members]) => members.length)
  return (
    <>
      {control ? (
        <ControlHead title="People">{accessText(people)}</ControlHead>
      ) : (
        <PageHead title="People" back="Profile" />
      )}
      <Standout ground={control ? 'paper' : 'flip'} className="people-summary">
        <div className="between">
          <span>
            <span className="sub">Can sign in</span>
            <strong className="figure">
              {people.filter((person) => person.on).length} <small>of {people.length}</small>
            </strong>
          </span>
          <Faces people={people} />
        </div>
        <PrivacyNote />
        <div className="buttons">
          <button type="button" className="btn primary large" onClick={() => open('invite')}>
            <Icon name="userPlus" />
            Create account
          </button>
          <button type="button" className="btn large" onClick={() => open('history')}>
            <Icon name="clock" />
            Changes
          </button>
        </div>
      </Standout>
      <div className="people-groups">
        {accounts.people.length > 6 && (
          <div className="search-field">
            <Icon name="search" />
            <input
              type="search"
              aria-label="Find a person"
              placeholder="Find a person"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
        )}
        {groups.map(([title, members]) => (
          <Group key={title} title={title} people={members} />
        ))}
        {!groups.length && (
          <section className="card">
            <Empty icon="user">{accounts.people.length ? 'No one by that name.' : 'No accounts yet.'}</Empty>
          </section>
        )}
      </div>
    </>
  )
}
