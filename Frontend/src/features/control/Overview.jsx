import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { CardHead } from '../../components/cards.jsx'
import { DayBars } from '../../components/charts/DayBars.jsx'
import { Segments } from '../../components/controls.jsx'
import { Icon } from '../../components/icons.jsx'
import {
  chartNames,
  lookRows,
  meterRows,
  overviewTitle,
  partRows,
  partsNote,
  peopleChart,
  peopleFacts,
  peopleText,
  sinceText,
} from '../../domain/overview.js'
import { ControlHead } from './ControlHead.jsx'
import { Meter } from './parts.jsx'
import { useOverview } from './useOverview.js'

/** Each leads to where something can be done about it. Without anything to look at, this is not here. */
function Look({ data }) {
  const { navigate, open } = useApp()
  const rows = lookRows(data)
  if (!rows.length) return null
  return (
    <section className="card wide control-look">
      <h2 className="heading">Needs a look</h2>
      {rows.map(({ id, icon, title, text, page, person }) => (
        <div className="row" key={id + (person ?? '')}>
          <button
            type="button"
            className="row-main"
            onClick={() => (person ? open('person', { id: person }) : navigate(page))}
          >
            <span className="tile warn">
              <Icon name={icon} />
            </span>
            <span className="row-text">
              <strong>{title}</strong>
              <small>{text}</small>
            </span>
            <Icon name="right" size={19} />
          </button>
        </div>
      ))}
    </section>
  )
}

function People({ data }) {
  const { today } = useApp()
  const [name, setName] = useState(chartNames[0])
  const [picked, pick] = useState(null)
  const { points, axis } = peopleChart(data, today, name === chartNames[1])
  const point = picked != null && points[picked]
  function choose(next) {
    pick(null)
    setName(next)
  }
  return (
    <section className="card control-people">
      <h2 className="heading">People</h2>
      <p className="figure" aria-live="polite">
        {point ? point.amount : data.people.week}
        <small>
          {(point ? point.amount : data.people.week) === 1 ? ' person' : ' people'}
          {point ? `, ${point.name}` : ' in the last 7 days'}
        </small>
      </p>
      <DayBars key={name} {...{ points, axis, picked, pick }} fmt={peopleText} name="How many people used the app" />
      <Segments label="What the chart shows" values={chartNames} value={name} select={choose} />
      <dl className="control-facts">
        {peopleFacts(data).map(([title, value]) => (
          <div key={title}>
            <dt>{title}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {sinceText(data, today) && <p className="sub">{sinceText(data, today)}</p>}
    </section>
  )
}

/** Only of those who said yes, and never a number that would tell on somebody. */
function Parts({ data }) {
  return (
    <section className="card">
      <CardHead title="What they use" />
      <p className="sub">{partsNote(data)}</p>
      {partRows(data).map((row) => (
        <Meter key={row.id} {...row} few={row.count === null} />
      ))}
    </section>
  )
}

function Free({ data }) {
  return (
    <section className="card control-free">
      <CardHead title="What is free" />
      <p className="sub">For everybody together. When one is used up, only that part rests.</p>
      {meterRows(data).map((row) => (
        <Meter key={row.name} {...row} />
      ))}
    </section>
  )
}

/** Whether anything needs a look, and how the app is used. Totals only: who did what is not in them. */
export function Overview() {
  const { data, problem } = useOverview()
  return (
    <>
      <ControlHead title="Overview">{overviewTitle(data) || problem || 'Looking it up'}</ControlHead>
      {data && (
        <>
          <Look data={data} />
          <div className="control-column">
            <People data={data} />
            <Free data={data} />
          </div>
          <div className="control-column">
            <Parts data={data} />
            <p className="privacy-note">
              <Icon name="shield" size={21} />
              <span>These are totals. What one person uses is never shown, and nothing here is about money.</span>
            </p>
          </div>
        </>
      )}
    </>
  )
}
