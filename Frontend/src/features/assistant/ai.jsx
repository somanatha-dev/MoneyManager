import { useApp } from '../../app/context.js'
import { CardHead } from '../../components/cards.jsx'
import { Icon } from '../../components/icons.jsx'
import { datePart } from '../../domain/model.js'
import { Say } from './Say.jsx'
import { useInsights } from './useInsights.js'
import { useSmallQuestion } from './useSmallQuestion.js'
import { aiLabel, insightProblem, ledes, switchedOff, whyNot } from './words.js'

// Where AI shows itself: whether it is on, what it wrote, and what it can be asked for on other screens.

export const AITag = ({ children }) => (
  <span className="tag ai-tag">
    <Icon name="spark" size={14} />
    {children}
  </span>
)

const Waiting = ({ children }) => (
  <p className="ai-more" role="status">
    <i className="ai-dots" aria-hidden="true" />
    {children}
  </p>
)

/** Says whether AI answers here. A tap leads to where that can be changed. */
export function AIStatus() {
  const { state, info, panel } = useApp().assist
  return (
    <button type="button" className={'tag ai-status ' + state} onClick={() => panel('settings')}>
      <Icon name="spark" size={14} />
      {aiLabel(info)}
      <span className="sr-only">. Assistant settings</span>
    </button>
  )
}

/** Why AI does not answer yet, with the next step for whoever can take it. Nothing once it is on. */
export function AIOffer({ children }) {
  const { state, info, panel } = useApp().assist
  if (!state || state === 'on') return null
  // The server only sends this to the super admin, who can do something about it.
  const { hint } = info.cloud
  return (
    <div className="ai-offer">
      <p>{switchedOff(info) || children || ledes[state]}</p>
      {hint && <small className="note">{`Only you see this, as the super admin. ${hint}`}</small>}
      {state === 'offer' && (
        <button type="button" className="btn small" onClick={() => panel('settings')}>
          <Icon name="spark" size={16} />
          Switch on AI
        </button>
      )}
    </div>
  )
}

/**
 * Lets AI choose the picture of a new category. `choose` gets the icon. Until then the usual one stays. `shown` is
 * the picture now, and `byItself` is false once a person chose one.
 */
export function IconHelp({ name, shown, byItself, choose }) {
  const { chats } = useApp().assist
  const { look, icon, waiting, problem } = useSmallQuestion({
    ...{ text: name.trim(), byItself, ask: chats.icon },
    done: ({ icon }) => icon && choose(icon),
  })
  if (waiting) return <Waiting>AI is picking an icon…</Waiting>
  if (icon && icon === shown) return <AITag>Icon picked by AI</AITag>
  if (problem || icon === null)
    return (
      <p className="note" role="status">
        {problem && problem !== 'invalid' ? whyNot(problem) : 'AI found no better icon. This one stays.'}
      </p>
    )
  return look ? (
    <button type="button" className="text-button" onClick={look}>
      <Icon name="spark" size={17} />
      Pick an icon with AI
    </button>
  ) : null
}

const kinds = { good: ['check', 'Going well'], watch: ['eye', 'Keep an eye on'], idea: ['spark', 'An idea'] }

/** `short` leaves out the figures behind it. */
function Insight({ kind, text, possible, figures, short }) {
  const { fmt, assist } = useApp()
  const [icon, title] = kinds[kind]
  return (
    <li className={'ai-insight ' + kind}>
      <span className="tile">
        <Icon name={icon} />
      </span>
      <div>
        <small>{possible && kind !== 'idea' ? 'Only a guess' : title}</small>
        <p>
          <Say parts={text} />
        </p>
        {(short ? [] : figures).map(({ name, value, shown, how, filter }) =>
          how ? (
            <small className="note" key={name}>
              {name}: <Say parts={how} /> = {value == null ? shown : fmt(value)}
            </small>
          ) : (
            <button
              key={name}
              type="button"
              className="text-button"
              onClick={() => assist.panel('rows', { title: name, filter })}
            >
              See {name}
            </button>
          )
        )}
      </div>
    </li>
  )
}

/** What AI notices in a stretch of time. It comes by itself, and again after entries changed. */
export function Insights({ from, to }) {
  const { assist, ask } = useApp()
  const { state } = assist
  const { items, waiting, problem, old, again } = useInsights(assist, { from, to }, state === 'on')
  return (
    <section className="card ai-insights" aria-busy={waiting}>
      <CardHead title="AI insights">
        {state === 'on' && items && (
          <button type="button" className="text-button" onClick={() => ask('What else stands out?', { from, to })}>
            Ask more
          </button>
        )}
      </CardHead>
      <AIOffer>
        {state === 'offer'
          ? 'AI can look at the totals of this period and point out changes, habits and ways to save.'
          : 'AI could point out changes, habits and ways to save here, but this server cannot use it yet.'}
      </AIOffer>
      {state === 'on' && !items && (
        <p className="sub">Changes, habits and ways to save that are easy to miss in the charts.</p>
      )}
      {items && (
        <ul>
          {items.map((item, i) => (
            <Insight key={i} {...item} />
          ))}
        </ul>
      )}
      {state !== 'on' ? null : waiting ? (
        <Waiting>AI is looking at your totals…</Waiting>
      ) : (
        <>
          {problem && (
            <p className="note" role="status">
              {insightProblem(problem)}
            </p>
          )}
          {!items && problem !== 'few' && (
            <button type="button" className="btn primary" onClick={again}>
              <Icon name="spark" size={18} />
              {problem ? 'Try again' : 'Find insights'}
            </button>
          )}
          {items && old && (
            <div className="ai-links">
              <small className="note">
                <Icon name="clock" size={15} />
                Your entries changed after this.
              </small>
              <button type="button" className="text-button" onClick={again}>
                Look again
              </button>
            </div>
          )}
          {items && !old && (
            <small className="note">Written by AI. Every figure was worked out from your own entries.</small>
          )}
        </>
      )}
    </section>
  )
}

/** The first of this month's insights, on Home. They are the same as in Reports, so this asks for nothing extra. */
export function Noticed() {
  const { assist, today, navigate } = useApp()
  const { items, waiting } = useInsights(assist, { from: datePart(today) + '-01', to: today }, true)
  if (!items && !waiting) return null
  return (
    <section className="card ai-insights home-noticed" aria-busy={waiting}>
      <CardHead title="AI noticed">
        {items && (
          <button type="button" className="text-button" onClick={() => navigate('Reports')}>
            All insights
          </button>
        )}
      </CardHead>
      {items ? (
        <ul>
          {items.slice(0, 2).map((item, i) => (
            <Insight key={i} {...item} short />
          ))}
        </ul>
      ) : (
        <Waiting>AI is looking at your month…</Waiting>
      )}
    </section>
  )
}
