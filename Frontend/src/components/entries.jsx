import { useState } from 'react'
import { useApp } from '../app/context.js'
import { categoryLook } from '../domain/categories.js'
import { inbound, label, levels, names, shift, sum, expenses, twelve } from '../domain/model.js'
import { Empty } from './controls.jsx'
import { Icon } from './icons.jsx'

const typeLook = {
  salary: ['bank', 'good'],
  income: ['in', 'good'],
  borrow: ['user', 'bill'],
  repay: ['out', 'bill'],
  invest: ['chart', 'accent'],
}

export function CategoryTile({ cat, type = 'expense', size = 20 }) {
  const { icon, tint } = categoryLook(cat)
  const [glyph, tone] = typeLook[type] || [icon, 'tint-' + tint]
  return (
    <span className={'tile ' + tone}>
      <Icon name={glyph} size={size} />
    </span>
  )
}

// Today's entries show their time. Earlier ones show their category. `brief` shows only the date.
export function Entries({ rows, empty = 'No entries here yet.', dated = false, brief = false }) {
  const { db, today, fmt, open } = useApp()
  if (!rows.length) return <Empty>{empty}</Empty>
  return rows.map((row) => {
    const category = db.cats.find((cat) => cat.id === row.cat)
    const credit = inbound(row)
    const title = row.note || category?.name || names[row.type]
    const time = row.date === today && twelve(row.time)
    const details = [
      dated || brief ? label(row.date, { weekday: 'short', day: 'numeric', month: 'short' }) : time,
      row.bill && 'Bill',
      !brief && !time && category && title !== category.name && category.name,
      !brief && row.type === 'expense' && levels[row.level],
      row.type !== 'expense' && title !== names[row.type] && names[row.type],
    ]
    return (
      <button type="button" className="row entry" key={row.id} onClick={() => open('entry', { id: row.id })}>
        <CategoryTile cat={category} type={row.type} />
        <span className="row-text">
          <strong>{title}</strong>
          <small>{details.filter(Boolean).join(', ')}</small>
        </span>
        <span className={'row-amount' + (credit ? ' in' : '')}>{fmt(row.amount, credit)}</span>
      </button>
    )
  })
}

// One day with its total. Days that were never checked say so.
export function DayGroup({ day, rows, highest }) {
  const { db, fmt, today, open } = useApp()
  const spent = sum(expenses(rows))
  const recent = { [today]: 'Today', [shift(today, -1)]: 'Yesterday' }[day]
  const date = label(day, {
    ...(recent ? { weekday: 'short' } : {}),
    day: 'numeric',
    month: 'short',
    ...(day.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }),
  })
  const unchecked = !db.reviewed[day] && day >= db.start && day <= today
  return (
    <section className="card day-group">
      <div className="card-head">
        <div>
          <h2 className="heading">{recent || label(day, { weekday: 'long' })}</h2>
          <span className="sub">
            {date}
            {highest ? ', your highest day' : ''}
          </span>
        </div>
        <button type="button" className="row-amount" onClick={() => open('review', { date: day })}>
          <span className="sr-only">Open this day, </span>
          {fmt(spent)}
        </button>
      </div>
      <Entries rows={rows} empty={unchecked ? 'Nothing was added.' : 'Nothing spent.'} />
      {unchecked && (
        <button type="button" className="btn soft full" onClick={() => open('review', { date: day })}>
          Check this day
        </button>
      )}
    </section>
  )
}

const page = 8

// Entries under a heading for each day, newest first.
export function DayGroups({ rows, highest, empty = 'Nothing matches. Try another word or filter.' }) {
  const [shown, show] = useState(page)
  const days = [...new Set(rows.map((row) => row.date))]
  if (!days.length)
    return (
      <section className="card">
        <Empty icon="search">{empty}</Empty>
      </section>
    )
  return (
    <>
      {days.slice(0, shown).map((day) => (
        <DayGroup key={day} day={day} rows={rows.filter((row) => row.date === day)} highest={day === highest} />
      ))}
      {days.length > shown && (
        <button type="button" className="btn full" onClick={() => show(shown + page * 2)}>
          Show earlier days
        </button>
      )}
    </>
  )
}
