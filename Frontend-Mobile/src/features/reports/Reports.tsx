import { useEffect, useEffectEvent, useRef, useState, type ComponentRef } from 'react'
import { View, type ScrollView } from 'react-native'
import { Columns, Page, PageHead } from '@/components/Page'
import { advance, datePart, earlier, lastDay, periods, shift, summary } from '@/domain/model.js'
import { useApp } from '@/state/app'
import { useLayout } from '@/theme/useLayout'
import { CategoryCard, CompareCard, FlowCard, NeedsCard } from './cards'
import { SpendingCard } from './SpendingCard'
import type { Kind } from './story'

export function Reports() {
  const { db, today, date, reportFrom, assist } = useApp()
  const { insets } = useLayout()
  const page = useRef<ComponentRef<typeof ScrollView>>(null)
  const needs = useRef<ComponentRef<typeof View>>(null)
  const flow = useRef<ComponentRef<typeof View>>(null)
  const [anchor, setAnchor] = useState(date)
  const [kind, setKind] = useState<Kind>('Month')
  const [custom, setCustom] = useState([datePart(date) + '-01', date])
  const period = periods(kind, anchor, custom, today)
  const { from, to } = period
  const range = { from, to }
  const data = summary(db, from, to)
  const previous = summary(db, period.prevFrom, period.prevTo)

  // Home opens the part of the report that matches the chart it was showing.
  const showSection = useEffectEvent(() => {
    const card = { Priority: needs, 'Money flow': flow }[reportFrom?.section || '']
    page.current?.scrollTo({ y: 0, animated: false })
    // From the top of the page, the place on screen is also the place on the page.
    if (card) card.current?.measureInWindow((x, y) => page.current?.scrollTo({ y: y - insets.top - 10 }))
  })
  useEffect(() => {
    if (!reportFrom) return
    const timer = setTimeout(() => showSection(), 360)
    return () => clearTimeout(timer)
  }, [reportFrom])

  function step(direction: 1 | -1) {
    const next =
      kind === 'Week'
        ? shift(from, direction * 7)
        : lastDay(advance(datePart(from), direction * (kind === 'Year' ? 12 : 1)))
    setAnchor(earlier(today, next))
  }

  return (
    <Page ref={page} head={<PageHead title="Reports" />}>
      <Columns
        parts={[
          {
            key: 'spending',
            side: 'both',
            node: <SpendingCard {...{ data, period, kind, setKind, step, setCustom }} />,
          },
          { key: 'insights', side: 'both', node: assist?.insights?.(range) },
          {
            key: 'needs',
            node: (
              <View ref={needs} collapsable={false}>
                <NeedsCard data={data} range={range} />
              </View>
            ),
          },
          { key: 'categories', side: 'right', node: <CategoryCard data={data} range={range} /> },
          {
            key: 'flow',
            node: (
              <View ref={flow} collapsable={false}>
                <FlowCard data={data} range={range} />
              </View>
            ),
          },
          { key: 'compare', side: 'right', node: <CompareCard {...{ data, previous, period, kind }} /> },
        ]}
      />
    </Page>
  )
}
