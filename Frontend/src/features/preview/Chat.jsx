import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { useApp } from '../../app/context.js'
import { IconButton } from '../../components/controls.jsx'
import { Icon } from '../../components/icons.jsx'
import { money } from '../../domain/model.js'
import { Answer } from './Answer.jsx'
import { examples } from './answers.js'

function ReplyTools({ message, submit }) {
  const { assist, db } = useApp()
  const [notice, setNotice] = useState('')
  const [rating, rate] = useState('')
  const { answer } = message
  async function copy() {
    const lines = [
      answer.text,
      ...(answer.metrics || []).map(({ name, value }) => name + ' ' + money(value)),
      answer.source,
    ]
    try {
      await navigator.clipboard.writeText(lines.join('\n'))
      setNotice('Copied')
    } catch {
      setNotice('Copy unavailable. Select the answer text.')
    }
  }
  return (
    <div className="ai-links ai-reply-tools">
      {!assist.chats.busy && !db.confirmed?.includes(message.id) && (
        <button type="button" onClick={() => submit(message.input, message)}>
          Retry
        </button>
      )}
      {answer && !answer.error && (
        <>
          <button type="button" onClick={copy}>
            Copy
          </button>
          <button type="button" aria-pressed={rating === 'yes'} onClick={() => rate('yes')}>
            Useful
          </button>
          <button type="button" aria-pressed={rating === 'no'} onClick={() => rate('no')}>
            Not useful
          </button>
        </>
      )}
      <small role="status">{notice || (rating && 'Feedback noted in preview')}</small>
    </div>
  )
}

function Turn({ message, last, submit }) {
  const { busy } = useApp().assist.chats
  const { answer, status, visible, context } = message
  return (
    <article className="ai-turn">
      <p className="ai-question">{message.input}</p>
      {context && <small className="note">{context.title}</small>}
      {answer ? (
        <Answer answer={answer} id={message.id} />
      ) : (
        <p>
          {status === 'stopped'
            ? visible + ' … Reply stopped.'
            : status === 'checking'
              ? 'Checking sample records…'
              : visible}
        </p>
      )}
      {(answer || status === 'stopped') && <ReplyTools message={message} submit={submit} />}
      {last && answer?.follow && !busy && (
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

function Intro({ context, submit }) {
  const [more, showMore] = useState(false)
  const questions = context
    ? [context.pace ? examples[0] : 'Explain this selection', examples[1], examples[3]]
    : more
      ? [...examples, 'Monthly review', 'Simulate error']
      : examples.slice(1, 4)
  return (
    <div className="ai-intro">
      <h2 className="headline">{context ? 'What would you like to understand?' : 'Where did your money go?'}</h2>
      <p className="lede">Ask about spending, check a bill or try a plan. Answers here are scripted, from sample data.</p>
      <div className="ai-examples">
        {questions.map((question) => (
          <button type="button" key={question} onClick={() => submit(question)}>
            {question}
            <Icon name="arrow" size={17} />
          </button>
        ))}
      </div>
      {!context && (
        <button type="button" className="text-button" onClick={() => showMore(!more)}>
          {more ? 'Fewer examples' : 'More examples'}
        </button>
      )}
    </div>
  )
}

function Composer({ submit, jump, toLatest }) {
  const { thread, patch, busy, stop } = useApp().assist.chats
  const input = useRef(null)
  const { draft, context } = thread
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
      {context && (
        <button type="button" className="chip" onClick={() => patch({ context: null })}>
          <span>{context.title}</span>
          <Icon name="close" size={15} />
          <span className="sr-only">Remove context</span>
        </button>
      )}
      <div className="ai-field">
        <textarea
          ref={input}
          aria-label="Ask a question"
          placeholder="Ask about the sample money"
          value={draft}
          rows={1}
          maxLength={1500}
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

export function Chat() {
  const { assist } = useApp()
  const { chats, back, panel } = assist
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
      if (atEnd.current) scroll.current.scrollTop = scroll.current.scrollHeight
    }
    fit()
    viewport.addEventListener('resize', fit)
    return () => viewport.removeEventListener('resize', fit)
  }, [])
  function toLatest() {
    scroll.current.scrollTop = scroll.current.scrollHeight
    atEnd.current = true
    setJump(false)
  }
  useLayoutEffect(() => {
    atEnd.current = true
  }, [thread.id])
  useLayoutEffect(() => {
    if (atEnd.current) scroll.current.scrollTop = scroll.current.scrollHeight
  }, [thread])
  function submit(text = thread.draft, retry) {
    toLatest()
    chats.send(text, retry)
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
        onScroll={(event) => {
          const area = event.currentTarget
          atEnd.current = area.scrollHeight - area.clientHeight - area.scrollTop < 55
          setJump(!atEnd.current)
        }}
      >
        {thread.messages.length ? (
          thread.messages.map((message) => (
            <Turn key={message.id} message={message} last={message === last} submit={submit} />
          ))
        ) : (
          <Intro key={thread.id} context={thread.context} submit={submit} />
        )}
      </div>
      <Composer submit={submit} jump={jump && !!last} toLatest={toLatest} />
      <span className="sr-only" role="status">
        {busy ? 'Preparing answer' : last?.status === 'done' ? 'Reply ready' : last?.status}
      </span>
    </section>
  )
}
