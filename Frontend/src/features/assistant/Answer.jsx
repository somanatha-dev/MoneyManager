import { useApp, useChat } from '../../app/context.js'
import { Pair } from '../../components/controls.jsx'
import { Icon } from '../../components/icons.jsx'
import { lowerFirst } from '../../components/words.js'
import { fullDate } from '../../domain/bills.js'
import { AIOffer, AITag } from './ai.jsx'
import { Say } from './Say.jsx'
import { noticeOf, proposalNames, proposalStates } from './words.js'

// Bars for one figure after another. A tap shows the entries behind it.
function Bars({ title, list, signed, show }) {
  const { fmt } = useApp()
  const size = ({ diff, value }) => Math.abs(signed ? diff : value)
  const most = Math.max(1, ...list.map(size))
  return (
    <div className="ai-changes">
      <h3 className="heading small">{title}</h3>
      {list.map((item) => (
        <button key={item.name} type="button" disabled={!item.now && !item.filter} onClick={() => show(item)}>
          <span>{item.name}</span>
          <i aria-hidden="true">
            <b className={signed && item.diff < 0 ? 'less' : ''} style={{ width: (size(item) * 100) / most + '%' }} />
          </i>
          <strong>{signed ? fmt(item.diff, true) : fmt(item.value)}</strong>
        </button>
      ))}
    </div>
  )
}

function DueBill({ bill }) {
  const { items, open, fmt, navigate } = useApp()
  const live = items.find((item) => item.key === bill.key)
  return (
    <button
      type="button"
      className="row"
      onClick={() => (live ? open('bill', { item: live, b: live.b }) : navigate('Bills'))}
    >
      <span className="row-text">
        <strong>{bill.name}</strong>
        <small>
          {fullDate(bill.due)}
          {live ? '' : ', paid or changed since'}
        </small>
      </span>
      <span className="row-amount">
        {bill.amount == null ? 'No amount yet' : (bill.estimate ? 'about ' : '') + fmt(bill.amount)}
      </span>
      <Icon name="right" size={17} />
    </button>
  )
}

// Sentences chosen by AI. Their amounts were filled in by the server, from the same entries.
function Explanation({ points, explain, notice, by }) {
  if (explain === 'wait')
    return (
      <p className="ai-more" role="status">
        <i className="ai-dots" aria-hidden="true" />
        Adding an explanation…
      </p>
    )
  const why = noticeOf(notice)
  if (!points?.length)
    return notice === 'rules' ? <AIOffer>{why}</AIOffer> : why ? <small className="note">{why}</small> : null
  return (
    <div className="ai-points">
      {!by && <AITag>Explained with AI</AITag>}
      {points.map((point, i) => (
        <p key={i}>
          {point.possible && <em>Possible reason: </em>}
          <Say parts={point.text} />
        </p>
      ))}
    </div>
  )
}

function Prepared({ proposal }) {
  const { assist } = useApp()
  const [action] = proposalNames[proposal.kind]
  if (proposal.state === 'open')
    return (
      <button type="button" className="btn primary" onClick={() => assist.panel('proposal', { proposal })}>
        {action}
      </button>
    )
  return (
    <strong className={'receipt' + (proposal.state === 'done' ? '' : ' off')}>
      {proposal.state === 'done' && <Icon name="check" size={18} />}
      {proposalStates[proposal.state]}
    </strong>
  )
}

export function Answer({ message, submit, last }) {
  const { assist, open, navigate, fmt } = useApp()
  const { chats } = useChat()
  const { answer } = message
  const { text, metrics = [], groups, bars, rows, bills = [], source, action, proposal, options = [] } = answer
  const show = (title, filter, more) => assist.panel('rows', { title, filter, ...more })
  // Buttons for the open question stay away once the chat has moved on.
  const choices = last && !chats.busy ? options : []
  return (
    <div className="ai-answer">
      {answer.by && <AITag>Answered with AI</AITag>}
      <p>
        <Say parts={text} />
      </p>
      <Explanation {...answer} />
      {metrics.map(({ name, value, shown, filter, note, how }) => (
        <Pair
          key={name}
          name={
            how ? (
              <>
                {name}
                <small>
                  <Say parts={how} />
                </small>
              </>
            ) : note ? (
              `${name}, ${lowerFirst(note)}`
            ) : (
              name
            )
          }
          value={shown ?? (value == null ? 'Not known' : fmt(value))}
          onClick={filter ? () => show(name, filter) : undefined}
        />
      ))}
      {groups?.list.length > 0 && <Bars {...groups} signed show={({ name, now, then }) => show(name, now, { then })} />}
      {bars?.list.length > 0 && <Bars {...bars} show={({ name, filter }) => show(name, filter)} />}
      {bills.map((bill) => (
        <DueBill key={bill.key} bill={bill} />
      ))}
      {rows?.count > 0 && (
        <button
          type="button"
          className="text-button ai-evidence"
          onClick={() => show('Behind this answer', rows.filter, { expected: rows })}
        >
          <Icon name="list" size={18} />
          {rows.count === 1 ? 'See the entry' : `See the ${rows.count} entries`}, {fmt(rows.total)}
        </button>
      )}
      {source && (
        <small className="note">
          <Say parts={source} />
        </small>
      )}
      {proposal && <Prepared proposal={proposal} />}
      {choices.length > 0 && (
        <div className="chips">
          {choices.map((option) => (
            <button type="button" className="chip" key={option} onClick={() => submit(option)}>
              {option}
            </button>
          ))}
        </div>
      )}
      {action && (
        <button
          type="button"
          className="btn"
          onClick={() => (action.to.page ? navigate(action.to.page) : open(action.to.open, action.to.with))}
        >
          {action.label}
        </button>
      )}
      {assist.isOld(message) && (
        <small className="note ai-old">
          <Icon name="clock" size={15} />
          Your entries changed after this answer.
        </small>
      )}
    </div>
  )
}
