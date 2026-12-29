import { useEffect, useState } from 'react'
import { useApp } from '../../app/context.js'
import { IconButton } from '../../components/controls.jsx'
import { AskButton, PageHead } from '../../components/PageHead.jsx'
import { advance, datePart, earlier, lastDay, periods, shift, summary } from '../../domain/model.js'
import { CategoryCard, CompareCard, FlowCard, NeedsCard } from './cards.jsx'
import { SpendingCard } from './SpendingCard.jsx'

// Home opens the part of the report that matches the chart it was showing.
const sections = { Priority: 'report-needs', 'Money flow': 'report-flow' }

export function Reports() {
  const { db, today, date, reportFrom, open, assist } = useApp()
  const [anchor, setAnchor] = useState(date)
  const [kind, setKind] = useState('Month')
  const [custom, setCustom] = useState([datePart(date) + '-01', date])
  const period = periods(kind, anchor, custom, today)
  const { from, to } = period
  const range = { from, to }
  const data = summary(db, from, to)
  const previous = summary(db, period.prevFrom, period.prevTo)

  useEffect(() => {
    if (sections[reportFrom]) document.getElementById(sections[reportFrom])?.scrollIntoView()
  }, [reportFrom])

  function step(direction) {
    const next =
      kind === 'Week'
        ? shift(from, direction * 7)
        : lastDay(advance(datePart(from), direction * (kind === 'Year' ? 12 : 1)))
    setAnchor(earlier(today, next))
  }

  return (
    <>
      <PageHead title="Reports">
        <AskButton />
        <IconButton className="rail-only" icon="download" label="Backup" onClick={() => open('backup')} />
      </PageHead>
      <SpendingCard {...{ data, period, kind, setKind, step, custom, setCustom }} />
      {assist.insights(range)}
      <NeedsCard data={data} range={range} />
      <CategoryCard data={data} range={range} />
      <FlowCard data={data} range={range} />
      <CompareCard {...{ data, previous, period, kind }} />
    </>
  )
}
