import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { Standout } from '../../components/cards.jsx'
import { Empty } from '../../components/controls.jsx'
import { Icon } from '../../components/icons.jsx'
import { PageHead } from '../../components/PageHead.jsx'
import { Faces, PersonRow, PrivacyNote } from './PersonRow.jsx'

export function People() {
  const { accounts, open } = useApp()
  const { people } = accounts
  const [query, setQuery] = useState('')
  const shown = people.filter((person) =>
    `${person.name} ${person.email}`.toLowerCase().includes(query.trim().toLowerCase())
  )
  return (
    <>
      <PageHead title="People" back="Profile" />
      <Standout className="people-summary">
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
        <button type="button" className="btn primary large full" onClick={() => open('invite')}>
          <Icon name="userPlus" />
          Create account
        </button>
      </Standout>
      <section className="card people-list" aria-label="People">
        {people.length > 6 && (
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
        {shown.map((person) => (
          <PersonRow key={person.id} person={person} />
        ))}
        {!shown.length && <Empty icon="user">{people.length ? 'No one by that name.' : 'No accounts yet.'}</Empty>}
      </section>
    </>
  )
}
