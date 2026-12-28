import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { IconButton } from '../../components/controls.jsx'
import { Icon } from '../../components/icons.jsx'

const contents = (thread) =>
  [thread.title, ...thread.messages.flatMap((message) => [message.input, message.answer?.text])]
    .join(' ')
    .toLowerCase()

// Renames or deletes one conversation.
function EditThread({ thread, remove, done }) {
  const { chats } = useApp().assist
  const [title, setTitle] = useState(thread.title)
  function submit(event) {
    event.preventDefault()
    if (remove) chats.remove(thread.id)
    else if (title.trim()) chats.rename(thread.id, title.trim())
    else return
    done()
  }
  return (
    <form className="form" onSubmit={submit}>
      {remove ? (
        <p>Delete “{thread.title}” and its draft?</p>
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
        <button className="btn primary">{remove ? 'Confirm delete' : 'Save name'}</button>
      </div>
    </form>
  )
}

export function History() {
  const { assist, close } = useApp()
  const { chats } = assist
  const [query, search] = useState('')
  const [editing, edit] = useState(null)
  const matches = chats.history.filter((thread) => contents(thread).includes(query.toLowerCase()))
  return (
    <div className="form ai-form">
      <div className="search-field">
        <Icon name="search" />
        <input
          type="search"
          aria-label="Search conversations"
          placeholder="Search conversations"
          value={query}
          onChange={(event) => search(event.target.value)}
        />
      </div>
      {!matches.length && <p>No conversations found.</p>}
      <div>
        {matches.map((thread) => {
          const current = thread.id === chats.thread.id
          const count = thread.messages.length
          if (editing?.id === thread.id)
            return <EditThread key={thread.id} thread={thread} remove={editing.remove} done={() => edit(null)} />
          return (
            <div className="row" key={thread.id}>
              <button
                type="button"
                className="row-text"
                aria-current={current ? 'true' : undefined}
                onClick={() => {
                  chats.select(thread.id)
                  close()
                }}
              >
                <strong>{thread.title}</strong>
                <small>
                  {current ? 'Open now, ' : ''}
                  {count} {count === 1 ? 'question' : 'questions'}
                  {thread.draft ? ', draft' : ''}
                </small>
              </button>
              <IconButton label={'Rename ' + thread.title} icon="edit" onClick={() => edit({ id: thread.id })} />
              <IconButton
                label={'Delete ' + thread.title}
                icon="trash"
                onClick={() => edit({ id: thread.id, remove: true })}
              />
            </div>
          )
        })}
      </div>
    </div>
  )
}
