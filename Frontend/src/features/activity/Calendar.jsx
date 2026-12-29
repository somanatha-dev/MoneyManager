import { useApp } from '../../app/context.js'
import { Icon } from '../../components/icons.jsx'
import { billIcon } from '../../domain/billCards.js'
import { openLoans } from '../../domain/insights.js'
import { dayOf, days, during, label, sum } from '../../domain/model.js'

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

// Steps of colour, not exact proportions. 0 is a day without spending.
const heat = (amount, top) => (amount ? Math.min(4, Math.ceil((amount / top) * 4.6) || 1) : 0)

function Day({ day, amount, top, coming, picked, pick }) {
  const { db, today, fmt, prefs } = useApp()
  const future = day > today
  const unchecked = !future && !db.reviewed[day] && day >= db.start
  const state = future ? 'future' : unchecked && !amount ? 'check' : undefined
  const words = [
    label(day, { weekday: 'long', day: 'numeric', month: 'long' }),
    future ? coming.map((item) => item.name).join(', ') : fmt(amount),
    unchecked ? 'to check' : '',
  ]
  return (
    <button
      type="button"
      className="day"
      disabled={future}
      data-state={state}
      data-heat={prefs.hidden || state ? undefined : heat(amount, top)}
      aria-pressed={picked}
      aria-current={day === today ? 'date' : undefined}
      aria-label={words.filter(Boolean).join(', ')}
      onClick={pick}
    >
      <b>{Number(day.slice(-2))}</b>
      {state === 'check' ? (
        <small>Check</small>
      ) : future ? (
        coming.slice(0, 1).map((item) => (
          <small key={item.name}>
            <Icon name={item.icon} size={16} />
            <span>{item.name}</span>
          </small>
        ))
      ) : amount && !prefs.hidden ? (
        <small>{fmt(amount)}</small>
      ) : null}
      {unchecked && amount > 0 && <i />}
    </button>
  )
}

export function Calendar({ rows, picked, pick }) {
  const { db, items, month } = useApp()
  const offset = (new Date(month + '-01T00:00:00Z').getUTCDay() + 6) % 7
  const cells = Array.from({ length: days(month) }, (_, index) => {
    const day = dayOf(month, index + 1)
    return { day, amount: sum(during(rows, day, day)) }
  })
  // One very expensive day should not turn every other day pale.
  const spent = cells
    .map((cell) => cell.amount)
    .filter(Boolean)
    .sort((a, b) => a - b)
  const top = spent[Math.floor(spent.length * 0.85)] || 1
  const comingOn = (day) => [
    ...items.filter((item) => item.due === day).map((item) => ({ name: item.b.name, icon: billIcon(item.b) })),
    ...openLoans(db)
      .filter((loan) => loan.due === day)
      .map((loan) => ({ name: loan.note, icon: 'user' })),
  ]
  return (
    <div className="calendar">
      {weekdays.map((name) => (
        <span className="weekday" key={name} aria-hidden="true">
          {name}
        </span>
      ))}
      {cells.map(({ day, amount }, index) => (
        <div key={day} style={index ? undefined : { gridColumnStart: offset + 1 }}>
          <Day {...{ day, amount, top }} coming={comingOn(day)} picked={picked === day} pick={() => pick(day)} />
        </div>
      ))}
    </div>
  )
}
