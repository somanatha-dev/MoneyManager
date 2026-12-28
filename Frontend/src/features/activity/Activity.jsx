import { initialFilters, useApp } from '../../app/context.js'
import { MonthControl, Segments } from '../../components/controls.jsx'
import { Groups } from '../../components/entries.jsx'
import { Field, Query } from '../../components/fields.jsx'
import { Icon } from '../../components/icons.jsx'
import {
  dayOf,
  days,
  during,
  earlier,
  expenses,
  findMatches,
  label,
  lastDay,
  levels,
  names,
  sum,
} from '../../domain/model.js'
import { DayPanel } from './DayPanel.jsx'

function Calendar() {
  const { db, data, month, date, today, prefs, fmt, selectDay, open } = useApp()
  const offset = (new Date(month + '-01T00:00:00Z').getUTCDay() + 6) % 7
  const cells = Array.from({ length: days(month) }, (_, index) => {
    const day = dayOf(month, index + 1)
    return { day, amount: sum(expenses(during(data.rows, day, day))) }
  })
  const high = Math.max(1, ...cells.map((cell) => cell.amount))
  function pick(day) {
    selectDay(day)
    if (window.matchMedia('(max-width: 720px)').matches) {
      open('review', { date: day })
    }
  }
  return (
    <>
      <div className="calendar">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => (
          <span className="weekday" key={day}>
            {day}
          </span>
        ))}
        {Array.from({ length: offset }, (_, index) => (
          <span key={index} />
        ))}
        {cells.map(({ day, amount }) => {
          const checked = db.reviewed[day]
          const pending = !checked && day >= db.start && day <= today
          const strength = prefs.hidden ? 0 : amount ? Math.round(8 + 19 * Math.sqrt(amount / high)) : 0
          const status = checked ? (amount ? 'Reviewed' : '') : pending ? 'To review' : ''
          return (
            <button
              className="calendar-day"
              data-status={checked ? (amount ? 'reviewed' : 'none') : pending ? 'pending' : undefined}
              type="button"
              key={day}
              disabled={day > today}
              aria-pressed={day === date}
              aria-current={day === today ? 'date' : undefined}
              style={{ '--intensity': strength + '%' }}
              onClick={() => pick(day)}
            >
              <span>
                {+day.slice(-2)}
                {checked ? <Icon name="check" size={13} /> : pending ? <i /> : null}
              </span>
              {checked && !amount && <small>None</small>} {amount > 0 && <small>{fmt(amount)}</small>}
              <b className="sr-only">
                {label(day, { weekday: 'long', day: 'numeric', month: 'long' })}{' '}
                {checked && !amount ? 'No spend' : status}
              </b>
            </button>
          )
        })}
      </div>
      <div className="calendar-legend">
        <span>● Reviewed</span>
        <span>– No spend</span>
        <span>◌ Check</span>
      </div>
    </>
  )
}

function FilterControls() {
  const { db, today, filters, setFilters } = useApp()
  const set = (name, value) => setFilters({ ...filters, [name]: value })
  const options = [
    ['type', 'Type', Object.entries(names)],
    ['cat', 'Category', db.cats.map((category) => [category.id, category.name])],
    ['bill', 'Bill', [...new Map(db.bills.map((b) => [b.group, b.name]))]],
    ['level', 'Priority', levels.map((name, index) => [index, name])],
  ]
  return (
    <div className="filter-controls">
      <div className="filters">
        {options.map(([name, title, list]) => (
          <Field label={title} key={name}>
            <select value={filters[name]} onChange={(event) => set(name, event.target.value)}>
              <option value="">
                All{' '}
                {name === 'bill'
                  ? 'bills'
                  : name === 'cat'
                    ? 'categories'
                    : name === 'level'
                      ? 'priorities'
                      : 'types'}
              </option>
              {list.map(([id, text]) => (
                <option value={id} key={id}>
                  {text}
                </option>
              ))}
            </select>
          </Field>
        ))}
        <Field label="From">
          <input
            type="date"
            max={filters.to || today}
            value={filters.from}
            onChange={(event) => set('from', event.target.value)}
          />
        </Field>
        <Field label="To">
          <input
            type="date"
            min={filters.from || undefined}
            max={today}
            value={filters.to}
            onChange={(event) => set('to', event.target.value)}
          />
        </Field>
        <button
          type="button"
          className="text-button"
          onClick={() => setFilters({ ...initialFilters, view: 'List' })}
        >
          Clear all
        </button>
      </div>
    </div>
  )
}

export function Activity() {
  const { assist, db, month, today, data, fmt, filters, setFilters, prefs } = useApp()
  const from = filters.from || month + '-01'
  const to = filters.to || earlier(today, lastDay(month))
  const entries = findMatches(during(db.rows, from, to), db, filters, prefs.hidden)
  return (
    <div className="activity-grid">
      <section className="panel calendar-panel">
        <div className="activity-toolbar">
          <Segments
            label="Activity view"
            values={['Calendar', 'List']}
            value={filters.view}
            select={(view) => setFilters(view === 'Calendar' ? initialFilters : { ...filters, view })}
            icons={['calendar', 'list']}
          />
          <span className="activity-total">
            <strong>{fmt(data.expense)}</strong> spent this month
          </span>
        </div>
        <Query value={filters.q} change={(q) => setFilters({ ...filters, q, view: 'List' })} />
        {assist?.activity(entries, from, to)}
        {filters.view === 'Calendar' ? (
          <div className="paper calendar-paper">
            <MonthControl />
            <Calendar />
          </div>
        ) : (
          <>
            <FilterControls />
            <Groups rows={entries} />
          </>
        )}
      </section>
      <div className="activity-side">
        <DayPanel />
      </div>
    </div>
  )
}
