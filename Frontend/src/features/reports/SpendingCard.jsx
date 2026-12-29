import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { Standout, Strip } from '../../components/cards.jsx'
import { DayBars } from '../../components/charts/DayBars.jsx'
import { IconButton } from '../../components/controls.jsx'
import { Entries } from '../../components/entries.jsx'
import { spendingGroups } from '../../domain/chartData.js'
import { planPerDay } from '../../domain/insights.js'
import { datePart, days, label, unreviewedDates } from '../../domain/model.js'
import { periodName, spendingStory } from './story.js'

const kinds = ['Week', 'Month', 'Year', 'Custom']

// Slots that have not happened yet, so a week, month or year always fills its width.
function upcomingSlots(kind, { from }, count) {
  const size = { Month: days(datePart(from)), Year: 12 }[kind] || count
  return Array.from({ length: Math.max(0, size - count) }, (_, i) => ({ a: 'later' + i, future: true, rows: [] }))
}

function axisFor(kind, groups) {
  const last = groups.length - 1
  if (kind === 'Week') return groups.map((_, i) => [i, ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][i]])
  if (kind === 'Year') return ['Jan', 'Mar', 'May', 'Jul', 'Sep', 'Nov'].map((name, i) => [i * 2, name])
  if (kind === 'Month')
    return [
      [0, label(groups[0].a)],
      [7, '8'],
      [14, '15'],
      [21, '22'],
      [last, String(last + 1)],
    ]
  return last
    ? [
        [0, label(groups[0].a)],
        [last, label(groups[last].a)],
      ]
    : [[0, label(groups[0].a)]]
}

function PickedPeriod({ group, name }) {
  const { fmt, open } = useApp()
  const oneDay = group.a === group.b
  return (
    <div className="picked-period" key={group.a}>
      <div className="between">
        <strong>{name}</strong>
        <span className="row-amount">{fmt(group.amount)}</span>
      </div>
      <Entries
        rows={group.rows.slice(0, 3)}
        dated={!oneDay}
        empty={group.checked ? 'Nothing spent.' : 'Nothing was added.'}
      />
      <button
        type="button"
        className="text-button"
        onClick={() => (oneDay ? open('review', { date: group.a }) : open('dayList', { from: group.a, to: group.b }))}
      >
        {oneDay ? (group.checked ? 'Open this day' : 'Check this day') : 'See each day'}
      </button>
    </div>
  )
}

export function SpendingCard({ data, period, kind, setKind, step, custom, setCustom }) {
  const { db, today, fmt, prefs, open } = useApp()
  const [picked, pick] = useState(null)
  const { from, to } = period
  const everyday = data.rows.filter((row) => !row.fixed)
  const groups = spendingGroups(period, kind, everyday, db.reviewed)
  const all = [...groups, ...upcomingSlots(kind, period, groups.length)]
  const single = groups[0].a === groups[0].b
  const plan = kind !== 'Year' && single ? planPerDay(data, datePart(from)) : 0
  const pending = unreviewedDates(db, from, to).filter((day) => day !== today)
  const { title, text } = spendingStory(db, data, fmt)
  const nameOf = (group) =>
    group.future
      ? 'Later'
      : kind === 'Year'
        ? label(group.a, { month: 'long' })
        : group.a === group.b
          ? label(group.a, { weekday: 'long', day: 'numeric', month: 'long' })
          : `${label(group.a)} to ${label(group.b)}`
  const move = (change) => {
    pick(null)
    change()
  }
  return (
    <Standout
      className="report-spending"
      strip={
        <Strip label="Report period">
          {kinds.map((name) => (
            <button key={name} type="button" aria-pressed={kind === name} onClick={() => move(() => setKind(name))}>
              {name}
            </button>
          ))}
        </Strip>
      }
    >
      <div className="between report-period">
        <IconButton icon="left" label="Earlier" disabled={kind === 'Custom'} onClick={() => move(() => step(-1))} />
        <span aria-live="polite">{periodName(period, kind, today)}</span>
        <IconButton
          icon="right"
          label="Later"
          disabled={kind === 'Custom' || to >= today}
          onClick={() => move(() => step(1))}
        />
      </div>
      {kind === 'Custom' && (
        <div className="form form-grid report-dates">
          {['From', 'To'].map((name, i) => (
            <label className="field" key={name}>
              <span className="field-name">{name}</span>
              <input
                type="date"
                min={i ? from : undefined}
                max={i ? today : to}
                value={custom[i]}
                onChange={({ target }) => {
                  if (target.value && target.validity.valid)
                    move(() => setCustom(i ? [from, target.value] : [target.value, to]))
                }}
              />
            </label>
          ))}
        </div>
      )}
      <h2 className="headline">{title}</h2>
      <p className="lede">{text}</p>
      <DayBars
        {...{ plan, picked, fmt }}
        key={kind + from + to}
        points={all.map((group) => ({ key: group.a, name: nameOf(group), amount: group.amount, future: group.future }))}
        pick={pick}
        axis={axisFor(kind, all)}
        hidden={prefs.hidden}
        name="Everyday spending"
        showTop
      />
      {picked != null && groups[picked] ? (
        <PickedPeriod group={groups[picked]} name={nameOf(groups[picked])} />
      ) : (
        <>
          <p className="sub">
            {plan > 0 && `The dotted line is your plan of ${fmt(Math.floor(plan / 100) * 100)} a day. `}
            Bills aren’t counted.
          </p>
          <div className="report-links">
            <button type="button" className="text-button" onClick={() => open('dayList', { from, to })}>
              Every day as a list
            </button>
            {pending.length > 0 && (
              <button type="button" className="text-button" onClick={() => open('review', { date: pending[0] })}>
                {pending.length === 1 ? label(pending[0]) + ' to check' : pending.length + ' days to check'}
              </button>
            )}
          </div>
        </>
      )}
    </Standout>
  )
}
