import { useState } from 'react'
import { initialFilters, useApp } from '../../app/context.js'
import { Standout, Strip } from '../../components/cards.jsx'
import { IconButton } from '../../components/controls.jsx'
import { DayGroup, DayGroups } from '../../components/entries.jsx'
import { Field, Query } from '../../components/fields.jsx'
import { Icon } from '../../components/icons.jsx'
import { AskButton, MonthButton, PageHead } from '../../components/PageHead.jsx'
import { entryCount } from '../../components/words.js'
import { clearFilters, filterChips } from '../../domain/filters.js'
import { spentByCategory } from '../../domain/insights.js'
import { during, earlier, expenses, findMatches, lastDay, levels, names, sum } from '../../domain/model.js'
import { Calendar } from './Calendar.jsx'

function Filters({ close }) {
  const { db, today, filters, setFilters } = useApp()
  const set = (name, value) => setFilters({ ...filters, [name]: value })
  const options = [
    ['type', 'Type', 'All types', Object.entries(names)],
    ['cat', 'Category', 'All categories', db.cats.map((cat) => [cat.id, cat.name])],
    ['level', 'How necessary', 'Any', levels.map((name, index) => [index, name])],
    ['bill', 'Bill', 'All bills', [...new Map(db.bills.map((b) => [b.group, b.name]))]],
  ]
  return (
    <section className="card filters" aria-label="Filters">
      <div className="card-head">
        <h2 className="heading">Find entries</h2>
        <IconButton icon="close" label="Close filters" onClick={close} />
      </div>
      <div className="form">
        <Query value={filters.q} change={(q) => set('q', q)} />
        <div className="form-grid">
          {options.map(([name, title, all, list]) => (
            <Field label={title} key={name}>
              <select value={filters[name]} onChange={(event) => set(name, event.target.value)}>
                <option value="">{all}</option>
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
        </div>
        <button type="button" className="btn" onClick={() => setFilters(initialFilters)}>
          Clear all
        </button>
      </div>
    </section>
  )
}

export function Activity() {
  const { assist, db, data, month, today, fmt, filters, setFilters, prefs, open, selectDay, goMonth } = useApp()
  const [picked, setPicked] = useState(null)
  const [filtering, showFilters] = useState(false)
  const { cat, type, level, bill } = filters
  const filtered = Object.entries(filters).some(([name, value]) => name !== 'cat' && value !== '')
  const from = filters.from || month + '-01'
  const to = filters.to || earlier(today, lastDay(month))
  const rows = findMatches(during(db.rows, from, to), db, filters, prefs.hidden)
  const everyday = expenses(data.rows).filter((row) => !row.fixed && (!cat || row.cat === cat))
  const top = spentByCategory(
    db,
    expenses(data.rows).filter((row) => !row.fixed)
  ).slice(0, 2)
  const perDay = [...new Set(everyday.map((row) => row.date))].map((day) => [day, sum(during(everyday, day, day))])
  const [highest] = perDay.sort((a, b) => b[1] - a[1])[0] || []
  // Picking another month makes the picked day stale.
  const day = picked?.startsWith(month) ? picked : null

  function pick(next) {
    if (next === day) {
      setPicked(null)
      goMonth(month)
      return
    }
    setPicked(next)
    selectDay(next)
    if (matchMedia('(max-width: 699px)').matches) open('review', { date: next })
  }
  const showCategory = (id) => setFilters({ ...filters, cat: id })
  // A category that has its own button above needs no second one here.
  const applied = filterChips({ ...filters, ...((filters.from || filters.to) && { from, to }) }, db, today).filter(
    ({ drop }) => drop[0] !== 'cat' || !top.some(({ id }) => id === cat)
  )

  return (
    <>
      <PageHead title="Activity">
        <AskButton />
        <IconButton icon="search" label="Search" onClick={() => open('search')} />
      </PageHead>
      <Standout
        className="activity-month"
        strip={
          <Strip label="Show">
            <button type="button" aria-pressed={!cat && !filtered} onClick={() => setFilters(initialFilters)}>
              All
            </button>
            {top.map(({ id, name }) => (
              <button
                type="button"
                key={id}
                aria-pressed={cat === id}
                onClick={() => showCategory(cat === id ? '' : id)}
              >
                <span>{name}</span>
              </button>
            ))}
            <button type="button" aria-pressed={filtering || filtered} onClick={() => showFilters(!filtering)}>
              Filters
            </button>
          </Strip>
        }
      >
        <div className="month-line">
          <span className="sub">{cat ? db.cats.find((item) => item.id === cat)?.name : 'Everyday'} in</span>
          <MonthButton className="text-button plain sub" />
        </div>
        <div className="between">
          <strong className="figure">{fmt(sum(everyday))}</strong>
          {!prefs.hidden && (
            <span className="legend heat-legend" aria-hidden="true">
              {[1, 2, 3, 4].map((level) => (
                <i key={level} className="swatch" style={{ background: `var(--heat-${level})` }} />
              ))}
              More
            </span>
          )}
        </div>
        <Calendar rows={everyday} picked={day} pick={pick} />
      </Standout>
      <div className="activity-list">
        {filtering && <Filters close={() => showFilters(false)} />}
        {applied.length > 0 && (
          <div className="chips" role="group" aria-label="Filters in use">
            {applied.map(({ label: name, drop }) => (
              <button
                type="button"
                className="chip"
                key={drop[0]}
                aria-label={`Remove ${name}`}
                onClick={() => setFilters(clearFilters(filters, drop))}
              >
                {name}
                <Icon name="close" size={15} />
              </button>
            ))}
          </div>
        )}
        {assist.activity({ rows, from, to, filters })}
        {filtered && (
          <p className="note activity-found">
            {entryCount(rows.length)}
            {type || cat || level || bill ? ', ' + fmt(sum(rows)) : ''}
          </p>
        )}
        {day && !filtered ? (
          <>
            <DayGroup day={day} rows={rows.filter((row) => row.date === day)} highest={day === highest} />
            <button type="button" className="btn full" onClick={() => pick(day)}>
              Show every day
            </button>
          </>
        ) : (
          <DayGroups
            key={month + JSON.stringify(filters)}
            rows={rows}
            highest={filtered ? null : highest}
            empty={filtered || cat ? undefined : 'Nothing is recorded this month.'}
          />
        )}
      </div>
    </>
  )
}
