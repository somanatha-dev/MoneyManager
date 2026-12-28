import { useLayoutEffect, useRef, useState } from 'react'
import { useApp } from '../../app/context.js'
import { Icon } from '../../components/icons.jsx'
import { IconButton } from '../../components/controls.jsx'
import { money } from '../../domain/model.js'
import { fullDate } from '../../domain/bills.js'
import { examples } from './answers.js'

export function History() {
  const {
    assist: { chats },
    close,
  } = useApp()
  const [q, search] = useState(''),
    [edit, set] = useState(null)
  const matches = chats.history.filter((t) =>
    [t.title, ...t.messages.flatMap((m) => [m.input, m.answer?.text])]
      .join(' ')
      .toLowerCase()
      .includes(q.toLowerCase())
  )
  return (
    <div className="form ai-form">
      <input
        type="search"
        aria-label="Search conversations"
        placeholder="Search conversations"
        value={q}
        onChange={(e) => search(e.target.value)}
      />
      {!matches.length && <p>No conversations found.</p>}
      {matches.map((t) => (
        <div className="ai-history" key={t.id}>
          {edit?.id === t.id ? (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (edit.remove) chats.remove(t.id)
                else if (edit.title.trim()) chats.rename(t.id, edit.title.trim())
                else return
                set(null)
              }}
            >
              {edit.remove ? (
                <p>Delete “{t.title}” and its draft?</p>
              ) : (
                <input
                  aria-label="Conversation name"
                  maxLength={80}
                  value={edit.title}
                  onChange={(e) => set({ ...edit, title: e.target.value })}
                />
              )}
              <div className="buttons">
                <button className="btn secondary" type="button" onClick={() => set(null)}>
                  Cancel
                </button>
                <button className="btn primary">{edit.remove ? 'Confirm delete' : 'Save name'}</button>
              </div>
            </form>
          ) : (
            <>
              <button
                aria-current={t.id === chats.thread.id ? 'true' : undefined}
                onClick={() => {
                  chats.select(t.id)
                  close()
                }}
              >
                {t.title}
                <small>
                  {t.id === chats.thread.id ? 'Current · ' : ''}
                  {t.messages.length} {t.messages.length === 1 ? 'question' : 'questions'}
                  {t.draft ? ' · Draft' : ''}
                </small>
              </button>
              <IconButton label={'Rename ' + t.title} icon="edit" onClick={() => set(t)} />
              <IconButton
                label={'Delete ' + t.title}
                icon="trash"
                onClick={() => set({ ...t, remove: true })}
              />
            </>
          )}
        </div>
      ))}
    </div>
  )
}

export function Answer({ answer: a, id }) {
  const {
    db,
    items,
    assist: { panel },
    open,
  } = useApp()
  const done = db.confirmed?.includes(id)
  const max = Math.max(1, ...(a.groups || []).map((g) => Math.abs(g.diff)))
  return (
    <div className="ai-answer">
      <p>{a.text}</p>
      {a.metrics?.map(({ name, value, rows }) => {
        const Tag = rows?.length ? 'button' : 'div'
        return (
          <Tag
            className="ai-metric"
            key={name}
            onClick={Tag === 'button' ? () => panel('rows', { rows, title: name }) : undefined}
          >
            <span>{name}</span>
            <strong>
              {money(value)}
              {Tag === 'button' && <Icon name="right" size={16} />}
            </strong>
          </Tag>
        )
      })}
      {!!a.groups?.length && (
        <div className="ai-diff">
          <h3>Change by category</h3>
          {a.groups.map((g) => (
            <button
              key={g.name}
              onClick={() => panel('rows', { rows: g.now, prior: g.then, title: g.name })}
            >
              <span>{g.name}</span>
              <i aria-hidden="true">
                <b style={{ width: (Math.abs(g.diff) * 100) / max + '%' }} />
              </i>
              <strong>
                {g.diff > 0 ? '+' : ''}
                {money(g.diff)}
              </strong>
            </button>
          ))}
        </div>
      )}
      {a.bills?.map((item) => {
        const live = items.find((i) => i.key === item.key)
        return (
          <button
            key={item.key}
            className="ai-metric"
            onClick={() => (live ? open('bill', { item: live, b: live.b }) : panel('stale'))}
          >
            <span>
              {item.b.name}
              <small>{fullDate(item.due)}</small>
            </span>
            <strong>
              {item.amount == null
                ? 'Amount pending'
                : money(item.amount) + (item.estimate ? ' estimate' : '')}{' '}
              <Icon name="right" />
            </strong>
          </button>
        )
      })}
      {a.source && <small>{a.source}</small>}
      {a.action && (
        <button className="btn secondary" onClick={() => open(a.action)}>
          Add bill
        </button>
      )}
      {a.proposal &&
        (done ? (
          <strong className="ai-good">Confirmed in preview ✓</strong>
        ) : (
          <button
            className="btn primary"
            onClick={() => panel('proposal', { proposal: a.proposal, id })}
          >
            {
              {
                entries: 'Review entries',
                goal: 'Review savings goal',
                setup: 'Review starting plan',
                bills: 'Review bills',
                budget: 'Review budget',
                purchase: 'Explore purchase',
              }[a.proposal.kind]
            }{' '}
            <Icon name="right" size={16} />
          </button>
        ))}
    </div>
  )
}

function Turn({ m, last, submit }) {
  const {
    assist: { chats },
    db,
  } = useApp()
  const [notice, set] = useState(''),
    [rating, rate] = useState('')
  const a = m.answer
  async function copy() {
    try {
      await navigator.clipboard.writeText(
        [a.text, ...(a.metrics || []).map((x) => x.name + ' ' + money(x.value)), a.source].join('\n')
      )
      set('Copied')
    } catch {
      set('Copy unavailable. Select the answer text.')
    }
  }
  return (
    <article className="ai-turn">
      <p className="ai-question">{m.input}</p>
      {m.context && <small>{m.context.title}</small>}
      {a ? (
        <Answer answer={a} id={m.id} />
      ) : m.status === 'stopped' ? (
        <p>{m.visible} … Reply stopped.</p>
      ) : m.status === 'checking' ? (
        <p>Checking sample records…</p>
      ) : (
        <p>{m.visible}</p>
      )}
      {(a || m.status === 'stopped') && (
        <div className="ai-reply-tools">
          {!chats.busy && !db.confirmed?.includes(m.id) && (
            <button onClick={() => submit(m.input, m)}>Retry</button>
          )}
          {a && !a.error && (
            <>
              <button onClick={copy}>Copy</button>
              <button aria-pressed={rating === 'yes'} onClick={() => rate('yes')}>
                Useful
              </button>
              <button aria-pressed={rating === 'no'} onClick={() => rate('no')}>
                Not useful
              </button>
            </>
          )}
          <small role="status">{notice || (rating && 'Feedback noted in preview')}</small>
        </div>
      )}
      {last && a?.follow && !chats.busy && (
        <div className="ai-follow">
          {a.follow.map((q) => (
            <button key={q} onClick={() => submit(q)}>
              {q}
            </button>
          ))}
        </div>
      )}
    </article>
  )
}

export function Chat() {
  const {
    assist: { chats, back, panel },
  } = useApp()
  const { thread: t, patch, busy } = chats
  const [more, show] = useState(false),
    [jump, setJump] = useState(false)
  const scroll = useRef(null),
    pin = useRef(true),
    input = useRef(null)
  const last = t.messages.at(-1)
  useLayoutEffect(() => {
    const viewport = window.visualViewport
    const shell = input.current.closest('.ai-chat')
    function fit() {
      if (!viewport || viewport.scale !== 1) return
      const squeezed = viewport.height + 115 < window.innerHeight
      shell.classList.toggle('with-keyboard', squeezed)
      if (squeezed) shell.style.setProperty('--keyboard-room', Math.max(215, viewport.height) + 'px')
      if (pin.current && scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight
    }
    fit()
    viewport?.addEventListener('resize', fit)
    return () => viewport?.removeEventListener('resize', fit)
  }, [])
  function bottom() {
    const el = scroll.current
    el.scrollTop = el.scrollHeight
    pin.current = true
    setJump(false)
  }
  useLayoutEffect(() => {
    pin.current = true
    scroll.current.scrollTop = scroll.current.scrollHeight
    input.current.focus({ preventScroll: true })
  }, [t.id])
  useLayoutEffect(() => {
    const el = input.current
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight, 130) + 'px'
    const area = scroll.current
    if (pin.current) area.scrollTop = area.scrollHeight
  }, [t])
  function submit(text = t.draft, retry) {
    bottom()
    chats.send(text, retry)
  }
  return (
    <section className="ai-chat" aria-label="Ask Your Finances">
      <header>
        <IconButton label="Back to source" icon="left" onClick={back} />
        <h1>Ask Your Finances</h1>
        <button className="text-button" onClick={() => panel('history')}>
          History
        </button>
        <IconButton
          icon="plus"
          label="New chat"
          onClick={() => {
            chats.create()
            show(false)
          }}
        />
      </header>
      <div
        className="ai-messages"
        ref={scroll}
        onScroll={(e) => {
          const el = e.currentTarget
          pin.current = el.scrollHeight - el.clientHeight - el.scrollTop < 55
          setJump(!pin.current)
        }}
      >
        {!t.messages.length && (
          <div className="ai-intro">
            <small>27 DEC 2026 · SAMPLE LEDGER</small>
            <h2>{t.context ? 'What would you like to understand?' : 'Where did your money go?'}</h2>
            <p>
              Explore recorded spending, check a bill or try a plan. This preview uses scripted answers
              in English.
            </p>
            <div className="ai-examples">
              {(t.context
                ? [t.context.pace ? examples[0] : 'Explain this selection', examples[1], examples[3]]
                : more
                  ? [...examples, 'Monthly review', 'Simulate error']
                  : examples.slice(1, 4)
              ).map((q) => (
                <button key={q} onClick={() => submit(q)}>
                  {q}
                  <Icon name="arrow" size={16} />
                </button>
              ))}
            </div>
            {!t.context && (
              <button className="text-button" onClick={() => show(!more)}>
                {more ? 'Fewer examples' : 'More examples'} <Icon name={more ? 'up' : 'down'} />
              </button>
            )}
          </div>
        )}
        {t.messages.map((m) => (
          <Turn key={m.id} m={m} last={m === last} submit={submit} />
        ))}
      </div>
      <form
        className="ai-composer"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        {jump && t.messages.length > 0 && (
          <button type="button" className="ai-jump" onClick={bottom}>
            Latest reply ↓
          </button>
        )}
        {t.context && (
          <button className="ai-context" type="button" onClick={() => patch({ context: null })}>
            {t.context.title} <Icon name="close" size={15} />
            <span className="sr-only">Remove context</span>
          </button>
        )}
        <div>
          <textarea
            ref={input}
            aria-label="Ask a question"
            placeholder="Ask about your sample finances…"
            value={t.draft}
            rows={1}
            maxLength={1500}
            onChange={(e) => patch({ draft: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                if (!busy) submit()
              }
            }}
          />
          {busy ? (
            <button className="btn secondary" type="button" onClick={chats.stop}>
              Stop
            </button>
          ) : (
            <button className="btn primary" disabled={!t.draft.trim()}>
              Send <Icon name="up" size={16} />
            </button>
          )}
        </div>
        <span className="sr-only" role="status">
          {busy ? 'Preparing answer' : last?.status === 'done' ? 'Reply ready' : last?.status}
        </span>
      </form>
    </section>
  )
}
