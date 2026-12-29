import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useApp, useChat } from '../../app/context.js'
import { FormError } from '../../components/fields.jsx'
import { History } from './History.jsx'

// The saved chats of this account. Words are looked for in names here, and in questions on the server.
export function Chats() {
  const { assist, close, error } = useApp()
  const { settings } = assist
  const { chats } = useChat()
  const { thread } = chats
  const [found, setFound] = useState(null)
  const [query, setQuery] = useState('')
  const [clearing, ask] = useState(false)
  const timer = useRef(0)
  const load = useEffectEvent(() => chats.list())
  useEffect(() => {
    load()
    return () => clearTimeout(timer.current)
  }, [])

  function search(text) {
    setQuery(text)
    setFound(null)
    clearTimeout(timer.current)
    if (text.trim().length > 1) timer.current = setTimeout(async () => setFound(await chats.find(text.trim())), 350)
  }
  const words = query.trim().toLowerCase()
  const all = chats.chats || []
  const matches = all.filter(({ id, title }) => title.toLowerCase().includes(words) || found?.some((x) => x.id === id))
  const threads = matches.map(({ id, title, turns }) => ({
    ...{ id, title, count: turns },
    current: id === thread.conversation,
    draft: id === thread.conversation && thread.draft,
  }))
  return (
    <div className="form ai-form">
      <FormError>{error}</FormError>
      {!settings.history && <p>New chats are not saved. You can change that in the assistant’s settings.</p>}
      {chats.chats ? (
        <History
          {...{ threads, search }}
          rename={chats.rename}
          remove={chats.remove}
          warning="for good"
          empty="Your chats will be listed here."
          select={(id) => {
            chats.select(id)
            close()
          }}
        />
      ) : (
        !error && <p role="status">Loading your chats…</p>
      )}
      {all.length > 0 &&
        (clearing ? (
          <>
            <p>Delete all {all.length} chats for good? Your entries stay as they are.</p>
            <div className="buttons">
              <button type="button" className="btn" onClick={() => ask(false)}>
                Cancel
              </button>
              <button type="button" className="btn primary" onClick={async () => (await chats.clear()) && ask(false)}>
                Delete all
              </button>
            </div>
          </>
        ) : (
          <button type="button" className="text-button" onClick={() => ask(true)}>
            Clear history
          </button>
        ))}
    </div>
  )
}
