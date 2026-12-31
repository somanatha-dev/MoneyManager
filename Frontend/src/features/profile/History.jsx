import { useEffect, useState } from 'react'
import { useApp } from '../../app/context.js'
import { Empty } from '../../components/controls.jsx'
import { FormError } from '../../components/fields.jsx'
import { Icon } from '../../components/icons.jsx'
import { historyIcons, historyWords } from '../../domain/people.js'
import { label, twelve } from '../../domain/model.js'

/** What admins did: with one person, or with everyone. */
export function History({ modal }) {
  const { accounts } = useApp()
  const person = accounts.people.find((item) => item.id === modal.id)
  const [events, setEvents] = useState(null)
  const [message, setMessage] = useState('')
  useEffect(() => {
    let here = true
    accounts.history(person).then(
      (found) => here && setEvents(found),
      (error) => here && setMessage(error.message)
    )
    return () => void (here = false)
    // Once, when the sheet opens. A list that changes while someone reads it is no help.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <div className="history">
      <p className="sub">
        Kept for a year. It never shows what people do with their own money or account, only when they delete it.
      </p>
      <FormError>{message}</FormError>
      {events?.map(({ id, by, name, action, at }) => (
        <div className="row" key={id}>
          <span className="tile">
            <Icon name={historyIcons[action] ?? 'user'} />
          </span>
          <span className="row-text">
            <strong>{historyWords[action] ?? 'Account changed'}</strong>
            <small>
              {[
                person ? '' : name,
                action === 'left' ? '' : by ? 'by ' + by : 'by you',
                label(at.slice(0, 10), { day: 'numeric', month: 'short' }) + ', ' + twelve(at.slice(11)),
              ]
                .filter(Boolean)
                .join(' · ')}
            </small>
          </span>
        </div>
      ))}
      {events && !events.length && <Empty icon="clock">Nothing yet.</Empty>}
      {!events && !message && <p role="status">Looking it up</p>}
    </div>
  )
}
