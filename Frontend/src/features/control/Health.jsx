import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { Icon } from '../../components/icons.jsx'
import { CardHead } from '../../components/cards.jsx'
import { DayBars } from '../../components/charts/DayBars.jsx'
import { healthRows, healthTitle } from '../../domain/control.js'
import { brokeChart, brokeText, weekRows } from '../../domain/overview.js'
import { ReportsCard, Space } from '../profile/ErrorReports.jsx'
import { useReports } from '../profile/useReports.js'
import { ControlHead } from './ControlHead.jsx'
import { useOverview } from './useOverview.js'

function Row({ icon, name, text, tone }) {
  return (
    <div className="row">
      <span className={'tile ' + tone}>
        <Icon name={icon} />
      </span>
      <span className="row-text">
        <strong>{name}</strong>
        <small>{text}</small>
      </span>
    </div>
  )
}

/** How the last weeks were: what broke on each day, and how the server did. */
function Lately() {
  const { today } = useApp()
  const { data } = useOverview()
  const [picked, pick] = useState(null)
  if (!data) return null
  const { points, axis } = brokeChart(data, today)
  const point = picked != null && points[picked]
  const all = points.reduce((sum, { amount }) => sum + (amount ?? 0), 0)
  return (
    <section className="card control-lately">
      <CardHead title="What broke" />
      <p className="sub" aria-live="polite">
        {point ? `${point.name}: ${brokeText(point.amount)}` : `In 4 weeks: ${brokeText(all)}`}
      </p>
      {all > 0 && <DayBars {...{ points, axis, picked, pick }} fmt={brokeText} name="Error reports for each day" />}
      <h3 className="heading small">The last 7 days</h3>
      {weekRows(data, today).map((row) => (
        <Row key={row.name} {...row} />
      ))}
    </section>
  )
}

/** Whether everything works, and what broke. It never says what anybody did. */
export function Health() {
  const state = useReports()
  const { server, space } = state
  return (
    <>
      <ControlHead title="Health">{healthTitle(state) || 'Looking it up'}</ControlHead>
      <div className="control-column">
        <section className="card control-now">
          <h2 className="heading">Right now</h2>
          {server ? (
            healthRows(server).map((row) => <Row key={row.name} {...row} />)
          ) : (
            <p className="sub">{state.problem || 'Looking it up'}</p>
          )}
          {space && <Space space={space} />}
        </section>
        <ReportsCard />
      </div>
      <Lately />
    </>
  )
}
