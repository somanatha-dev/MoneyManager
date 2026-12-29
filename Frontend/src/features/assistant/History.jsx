import { useState } from 'react'
import { IconButton } from '../../components/controls.jsx'
import { Icon } from '../../components/icons.jsx'

// Renames or deletes one conversation.
function EditThread({ thread, removing, warning, rename, remove, done }) {
  const [title, setTitle] = useState(thread.title)
  function submit(event) {
    event.preventDefault()
    if (removing) remove(thread.id)
    else if (title.trim()) rename(thread.id, title.trim())
    else return
    done()
  }
  return (
    <form className="form" onSubmit={submit}>
      {removing ? (
        <p>
          Delete “{thread.title}” {warning}?
        </p>
      ) : (
        <input
          aria-label="Conversation name"
          maxLength={80}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
      )}
      <div className="buttons">
        <button className="btn" type="button" onClick={done}>
          Cancel
        </button>
        <button className="btn primary">{removing ? 'Confirm delete' : 'Save name'}</button>
      </div>
    </form>
  )
}

/** A list of chats: `{ id, title, count, current, draft }`. `search` is called with every change of the words. */
export function History({ threads, search, select, rename, remove, warning, empty = 'No conversations found.' }) {
  const [query, setQuery] = useState('')
  const [editing, edit] = useState(null)
  return (
    <>
      <div className="search-field">
        <Icon name="search" />
        <input
          type="search"
          aria-label="Search conversations"
          placeholder="Search conversations"
          value={query}
          maxLength={100}
          onChange={(event) => {
            setQuery(event.target.value)
            search(event.target.value)
          }}
        />
      </div>
      {!threads.length && <p>{query ? 'No conversations found.' : empty}</p>}
      <div>
        {threads.map((thread) => {
          const { id, title, count, current, draft } = thread
          if (editing?.id === id)
            return (
              <EditThread
                key={id}
                {...{ thread, rename, remove, warning }}
                removing={editing.remove}
                done={() => edit(null)}
              />
            )
          return (
            <div className="row" key={id}>
              <button
                type="button"
                className="row-text"
                aria-current={current ? 'true' : undefined}
                onClick={() => select(id)}
              >
                <strong>{title}</strong>
                <small>
                  {current ? 'Open now, ' : ''}
                  {count} {count === 1 ? 'question' : 'questions'}
                  {draft ? ', draft' : ''}
                </small>
              </button>
              <IconButton label={'Rename ' + title} icon="edit" onClick={() => edit({ id })} />
              <IconButton label={'Delete ' + title} icon="trash" onClick={() => edit({ id, remove: true })} />
            </div>
          )
        })}
      </div>
    </>
  )
}
