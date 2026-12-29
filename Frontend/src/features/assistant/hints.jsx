import { useApp } from '../../app/context.js'
import { Icon } from '../../components/icons.jsx'
import { entryCount } from '../../components/words.js'
import { sum, twelve } from '../../domain/model.js'
import { dayHints } from '../../domain/observe.js'

function Offer({ icon, title, text, onClick }) {
  return (
    <button type="button" className="row" onClick={onClick}>
      <span className="tile">
        <Icon name={icon} />
      </span>
      <span className="row-text">
        <strong>{title}</strong>
        {text && <small>{text}</small>}
      </span>
      <Icon name="right" size={18} />
    </button>
  )
}

const asking = /\?$|^(?:why|how|what|when|which|can|could|did|do|is|are|am|will|should|compare|show)\b/i

/** Leads from a search to Activity with its filters, or to the chat. `found` is what the sentence meant, if anything. */
export function SearchHelp({ text, found, rows }) {
  const { fmt, ask, showEntries } = useApp()
  const question = asking.test(text)
  if (!found && !question) return null
  return (
    <div className="ai-offers">
      {found && (
        <Offer
          icon="sliders"
          title={found.chips.map(({ label }) => label).join(', ')}
          text={`${entryCount(rows.length)}, ${fmt(sum(rows))}. Open in Activity`}
          onClick={() => showEntries(found.filters)}
        />
      )}
      {question && <Offer icon="spark" title={`Ask “${text}”`} onClick={() => ask(text)} />}
    </div>
  )
}

/** What may be missing or saved twice on a day, for the nightly review. Nothing is shown when nothing stands out. */
export function DayHints({ day }) {
  const { db, today, fmt, items, open } = useApp()
  const { twins, usual, bills } = dayHints(db, day, today)
  const nameOf = (row) => row.note || db.cats.find(({ id }) => id === row.cat)?.name
  const due = bills.map(({ key }) => items.find((item) => item.key === key)).filter(Boolean)
  if (!twins.length && !usual.length && !due.length) return null
  return (
    <section className="ai-offers">
      <h3 className="heading small">Worth a look</h3>
      {twins.map(([row, other]) => (
        <Offer
          key={other.id}
          icon="copy"
          title={`${nameOf(other)} is here twice`}
          text={`${fmt(other.amount)} at ${twelve(row.time)} and ${twelve(other.time)}`}
          onClick={() => open('entry', { id: other.id })}
        />
      ))}
      {due.map((item) => (
        <Offer
          key={item.key}
          icon="calendar"
          title={`Did you pay ${item.b.name}?`}
          text={`Due this day, ${fmt(item.amount)}`}
          onClick={() => open('bill', { item, b: item.b })}
        />
      ))}
      {usual.map((row) => (
        <Offer
          key={row.id}
          icon="plus"
          title={`${nameOf(row)}?`}
          text="You often buy this on such a day"
          onClick={() => open('entry', { id: row.id, copy: true, date: day })}
        />
      ))}
    </section>
  )
}
