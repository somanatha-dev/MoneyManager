import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { CardHead } from '../../components/cards.jsx'
import { DayBars } from '../../components/charts/DayBars.jsx'
import { planPerDay, weekSoFar } from '../../domain/insights.js'
import { label, shift, sum } from '../../domain/model.js'

export function WeekCard() {
  const { db, data, date, today, month, fmt, prefs, navigate } = useApp()
  const [picked, pick] = useState(null)
  const week = weekSoFar(db, date, today)
  const total = sum(week.rows)
  const gap = total - week.before
  const points = Array.from({ length: 7 }, (_, i) => {
    const day = shift(week.from, i)
    return {
      key: day,
      name: label(day, { weekday: 'long', day: 'numeric', month: 'long' }),
      amount: sum(week.rows.filter((row) => row.date === day)),
      future: day > today,
    }
  })
  return (
    <section className="card home-week">
      <CardHead title={fmt(total) + ' this week'}>
        <button type="button" className="text-button" onClick={() => navigate('Reports')}>
          See the week
        </button>
      </CardHead>
      <p className="sub">
        {picked != null
          ? `${points[picked].name}: ${fmt(points[picked].amount)}`
          : gap === 0
            ? 'The same as the week before.'
            : `${fmt(Math.abs(gap))} ${gap > 0 ? 'more' : 'less'} than the week before.`}
      </p>
      <DayBars
        {...{ points, picked, pick, fmt }}
        plan={planPerDay(data, month)}
        axis={points.map((point, i) => [i, label(point.key, { weekday: 'short' })])}
        hidden={prefs.hidden}
        name="Everyday spending for each day this week"
        showTop
      />
    </section>
  )
}
