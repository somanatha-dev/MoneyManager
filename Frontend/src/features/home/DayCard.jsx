import { useApp } from '../../app/context.js'
import { CardHead } from '../../components/cards.jsx'
import { Entries } from '../../components/entries.jsx'
import { Icon } from '../../components/icons.jsx'
import { reviewCommand } from '../../domain/commands.js'
import { during, expenses, label, sum } from '../../domain/model.js'

/** More than these are behind “See all”. */
const limit = 5

// One day's entries, with a single tap to say the list is complete.
export function DayCard() {
  const { db, date, today, fmt, save, open } = useApp()
  const rows = during(db.rows, date, date)
  const checked = db.reviewed[date]
  const isToday = date === today
  const name = isToday ? 'today' : label(date, { weekday: 'long' })
  return (
    <section className="card home-today">
      <CardHead title={isToday ? 'Today' : label(date, { weekday: 'short', day: 'numeric', month: 'short' })}>
        <button type="button" className="text-button plain row-amount" onClick={() => open('review', { date })}>
          {fmt(sum(expenses(rows)))}
        </button>
      </CardHead>
      <Entries
        rows={rows.slice(0, limit)}
        empty={checked ? 'Nothing spent.' : isToday ? 'Nothing added yet today.' : 'Nothing was added.'}
      />
      {rows.length > limit && (
        <button type="button" className="text-button" onClick={() => open('review', { date })}>
          See all {rows.length}
        </button>
      )}
      {checked ? (
        <p className="note day-done">
          <Icon name="check" size={18} weight={2.2} />
          Checked. Nothing is missing.
        </p>
      ) : (
        <button
          type="button"
          className="btn full day-done"
          onClick={() =>
            save(
              { ...db, reviewed: { ...db.reviewed, [date]: true } },
              rows.length ? 'Day checked.' : 'Nothing spent that day.',
              reviewCommand(date)
            )
          }
        >
          <Icon name="check" size={19} weight={2.2} />
          {rows.length ? 'That’s everything for ' + name : 'Nothing spent ' + (isToday ? 'today' : 'that day')}
        </button>
      )}
    </section>
  )
}
