import { useState } from 'react'
import { useApp } from '../../app/context.js'
import {
  advance,
  datePart,
  earlier,
  expenses,
  lastDay,
  periods,
  shift,
  summary,
  unreviewedDates,
} from '../../domain/model.js'
import { ReportBoard } from './ReportBoard.jsx'
import { Comparison, Matrix } from './breakdowns.jsx'
import { River, Statement } from './cashflow.jsx'

export function Reports() {
  const { db, today, date, reportFromHome } = useApp()
  const [anchor, setAnchor] = useState(date)
  const [kind, setKind] = useState(!reportFromHome ? 'Week' : 'Month')
  const [custom, setCustom] = useState([datePart(date) + '-01', date])
  const period = periods(kind, anchor, custom, today)
  const { from, to, prevFrom, prevTo } = period
  const data = summary(db, from, to)
  const previous = summary(db, prevFrom, prevTo)
  const pending = unreviewedDates(db, from, to)
  const step = (direction) => {
    let next
    if (kind === 'Day' || kind === 'Week') next = shift(from, direction * (kind === 'Week' ? 7 : 1))
    else next = lastDay(advance(datePart(from), direction * (kind === 'Year' ? 12 : 1)))
    setAnchor(earlier(today, next))
  }
  const barSelection = useState(null)
  const priority = useState(0)
  const categorySelection = useState(null)
  return (
      <ReportBoard
        {...{
          barSelection,
          priority,
          categorySelection,
          data,
          previous,
          period,
          kind,
          setKind,
          step,
          pending,
          custom,
          setCustom,
        }}
        matrix={<Matrix rows={expenses(data.rows)} from={from} to={to} />}
        comparison={<Comparison db={db} period={period} current={data} previous={previous} />}
        statement={<Statement data={data} from={from} to={to} />}
        flow={<River data={data} from={from} to={to} />}
      />
    )
}
