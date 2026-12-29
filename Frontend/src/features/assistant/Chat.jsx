import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { useApp, useChat } from '../../app/context.js'
import { IconButton } from '../../components/controls.jsx'
import { Icon } from '../../components/icons.jsx'

// The chat page. Its words and what its buttons do are in `assist.view`, made in useAssist.jsx.

function ReplyTools({ message, submit }) {
  const { view, chats } = useChat()
  const [notice, setNotice] = useState('')
  const [rating, rate] = useState({ true: 'yes', false: 'no' }[message.useful] || '')
  const again = !chats.busy && view.again(message)
  async function copy() {
    try {
      await navigator.clipboard.writeText(view.copy(message))
      setNotice('Copied')
    } catch {
      setNotice('Copy unavailable. Select the answer text.')
    }
  }
  function choose(value) {
    setNotice('')
    rate(value)
    view.rate?.(message, value === 'yes')
  }
  return (
    <div className="ai-links ai-reply-tools">
      {again && (
        <button type="button" onClick={() => submit(message.input, message)}>
          {again}
        </button>
      )}
      {!chats.busy && view.deeper?.(message) && (
        <button type="button" className="ai-deeper" onClick={() => view.askAI(message)}>
          <Icon name="spark" size={15} />
          Ask AI instead
        </button>
      )}
      {message.answer && (
        <>
          <button type="button" onClick={copy}>
            Copy
          </button>
          <button type="button" aria-pressed={rating === 'yes'} onClick={() => choose('yes')}>
            Useful
          </button>
          <button type="button" aria-pressed={rating === 'no'} onClick={() => choose('no')}>
            Not useful
          </button>
        </>
      )}
      <small role="status">{notice || (rating && view.noted)}</small>
    </div>
  )
}

function Turn({ message, last, submit }) {
  const { view, chats } = useChat()
  const { answer, status } = message
  const { Answer } = view
  return (
    <article className="ai-turn">
      <p className="ai-question">{message.input}</p>
      {answer ? (
        <Answer message={message} submit={submit} last={last} />
      ) : (
        <p className={status === 'checking' ? 'ai-more' : undefined}>
          {status === 'checking' && <i className="ai-dots" aria-hidden="true" />}
          {view.waiting(message)}
        </p>
      )}
      {(answer || ['stopped', 'error'].includes(status)) && <ReplyTools message={message} submit={submit} />}
      {last && answer?.follow && !chats.busy && (
        <div className="chips">
          {answer.follow.map((question) => (
            <button type="button" className="chip" key={question} onClick={() => submit(question)}>
              {question}
            </button>
          ))}
        </div>
      )}
    </article>
  )
}

function Intro({ submit }) {
  const { view } = useChat()
  const [open, showMore] = useState(false)
  const { title, lede, first, more = [], foot } = view.intro
  const questions = open ? [...first, ...more] : first
  return (
    <div className="ai-intro">
      <h2 className="headline">{title}</h2>
      <p className="lede">{lede}</p>
      <div className="ai-examples">
        {questions.map((question) => (
          <button type="button" key={question} onClick={() => submit(question)}>
            {question}
            <Icon name="arrow" size={17} />
          </button>
        ))}
      </div>
      {more.length > 0 && (
        <button type="button" className="text-button" onClick={() => showMore(!open)}>
          {open ? 'Fewer examples' : 'More examples'}
        </button>
      )}
      {foot}
    </div>
  )
}

function Composer({ submit, jump, toLatest }) {
  const { view, chats } = useChat()
  const { thread, patch, busy, stop } = chats
  const input = useRef(null)
  const { draft } = thread
  useLayoutEffect(() => {
    input.current.focus({ preventScroll: true })
  }, [thread.id])
  // The field grows with the question.
  useLayoutEffect(() => {
    const field = input.current
    field.style.height = 'auto'
    field.style.height = Math.min(field.scrollHeight, 130) + 'px'
  }, [draft])
  return (
    <form
      className="ai-composer"
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
    >
      {jump && (
        <button type="button" className="btn small ai-jump" onClick={toLatest}>
          Latest reply
          <Icon name="down" size={16} />
        </button>
      )}
      {view.chips.length > 0 && (
        <div className="ai-context" role="group" aria-label="What this is about">
          {view.chips.map(({ label, remove }) => (
            <button type="button" className="chip" key={label} onClick={remove}>
              <span>{label}</span>
              <Icon name="close" size={15} />
              <span className="sr-only">Remove context</span>
            </button>
          ))}
        </div>
      )}
      <div className="ai-field">
        <textarea
          ref={input}
          aria-label="Ask a question"
          placeholder={view.placeholder}
          value={draft}
          rows={1}
          maxLength={view.longest}
          onChange={(event) => patch({ draft: event.target.value })}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
            event.preventDefault()
            if (!busy) submit()
          }}
        />
        {busy ? (
          <button type="button" className="btn" onClick={stop}>
            Stop
          </button>
        ) : (
          <IconButton className="send" icon="up" label="Send" type="submit" disabled={!draft.trim()} />
        )}
      </div>
    </form>
  )
}

/** Where the newest question starts, or as far down as it goes. A long answer is then read from its first line. */
function latest(area) {
  const turn = area.querySelector('.ai-turn:last-of-type')
  const top = turn ? turn.getBoundingClientRect().top - area.getBoundingClientRect().top + area.scrollTop : 0
  return Math.min(top, area.scrollHeight - area.clientHeight)
}
const follow = (area) => (area.scrollTop = latest(area))

export function Chat() {
  const { assist } = useApp()
  const { back, panel } = assist
  const { chats, view } = useChat()
  const { thread, busy } = chats
  const [jump, setJump] = useState(false)
  const chat = useRef(null)
  const scroll = useRef(null)
  const atEnd = useRef(true)
  const last = thread.messages.at(-1)

  // A phone keyboard covers the page instead of resizing it, so the chat shrinks to what is left.
  useLayoutEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    function fit() {
      if (viewport.scale !== 1) return
      const squeezed = viewport.height + 115 < window.innerHeight
      chat.current.classList.toggle('with-keyboard', squeezed)
      chat.current.style.setProperty('--room', viewport.height + 'px')
      if (atEnd.current) follow(scroll.current)
    }
    fit()
    viewport.addEventListener('resize', fit)
    return () => viewport.removeEventListener('resize', fit)
  }, [])
  function toLatest() {
    follow(scroll.current)
    atEnd.current = true
    setJump(false)
  }
  useLayoutEffect(() => {
    atEnd.current = true
  }, [thread.id])
  useLayoutEffect(() => {
    if (atEnd.current) follow(scroll.current)
  }, [thread])
  function submit(text = thread.draft, retry) {
    toLatest()
    view.send(text, retry)
  }
  // A question typed on another screen is asked as soon as its chat opens.
  const askWaiting = useEffectEvent(() => thread.question && submit(thread.question))
  useEffect(() => {
    const timer = setTimeout(() => askWaiting(), 0)
    return () => clearTimeout(timer)
  }, [thread.id])

  return (
    <section className="ai-chat" aria-label="Ask about your money" ref={chat}>
      <header>
        <IconButton label="Back" icon="left" onClick={back} />
        <h1 className="heading">Ask</h1>
        {view.status}
        <button type="button" className="text-button" onClick={() => panel('history')}>
          History
        </button>
        <IconButton icon="plus" label="New chat" onClick={() => chats.create()} />
      </header>
      <div
        className="ai-messages"
        ref={scroll}
        tabIndex={0}
        role="log"
        aria-label="Conversation"
        aria-busy={thread.loading}
        onScroll={(event) => {
          const area = event.currentTarget
          atEnd.current = area.scrollTop > latest(area) - 55
          setJump(!atEnd.current)
        }}
      >
        {view.above}
        {thread.messages.length
          ? thread.messages.map((message) => (
              <Turn key={message.id || message.key} message={message} last={message === last} submit={submit} />
            ))
          : !view.above && <Intro key={thread.id} submit={submit} />}
      </div>
      <Composer submit={submit} jump={jump && !!last} toLatest={toLatest} />
      <span className="sr-only" role="status">
        {busy ? 'Preparing answer' : last?.status === 'done' ? 'Reply ready' : last?.status}
      </span>
    </section>
  )
}
