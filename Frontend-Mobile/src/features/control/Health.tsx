import { useState } from 'react'
import { StyleSheet } from 'react-native'
import { Card, RowItem, Tile } from '@/components/cards'
import { Text } from '@/components/Text'
import { DayBars } from '@/components/charts/DayBars'
import { healthRows, healthTitle } from '@/domain/control.js'
import { brokeChart, brokeText, weekRows } from '@/domain/overview.js'
import { ReportsCard, SpaceBar } from '@/features/profile/ErrorReports'
import { useReports } from '@/features/profile/useReports'
import { useApp } from '@/state/app'
import { ControlPage } from './ControlPage'
import { useOverview } from './useOverview'

/** What the server can do right now, and how full the database is. */
function RightNow() {
  const { server, space, problem } = useReports()
  return (
    <Card>
      <Text kind="heading" accessibilityRole="header">
        Right now
      </Text>
      {server ? (
        healthRows(server).map(({ icon, name, text, tone }, i) => (
          <RowItem key={name} first={!i} lead={<Tile icon={icon} tone={tone || 'plain'} />} title={name} text={text} />
        ))
      ) : (
        <Text kind="sub">{problem || 'Looking it up'}</Text>
      )}
      {space && <SpaceBar space={space} />}
    </Card>
  )
}

/** How the last weeks were: what broke on each day, and how the server did. */
function Lately() {
  const { today } = useApp()
  const { data } = useOverview()
  const [picked, pick] = useState<number | null>(null)
  if (!data) return null
  const { points, axis } = brokeChart(data, today)
  const point = picked != null ? points[picked] : undefined
  const all = points.reduce((sum, { amount }) => sum + (amount ?? 0), 0)
  return (
    <Card>
      <Text kind="heading" accessibilityRole="header">
        What broke
      </Text>
      <Text kind="sub" accessibilityLiveRegion="polite">
        {point ? `${point.name}: ${brokeText(point.amount ?? 0)}` : `In 4 weeks: ${brokeText(all)}`}
      </Text>
      {all > 0 && (
        <DayBars {...{ points, axis, picked, pick }} fmt={brokeText} name="Error reports for each day" height={130} />
      )}
      <Text kind="headingSmall" accessibilityRole="header" style={styles.week}>
        The last 7 days
      </Text>
      {weekRows(data, today).map(({ icon, name, text, tone }, i) => (
        <RowItem key={name} first={!i} lead={<Tile icon={icon} tone={tone || 'plain'} />} title={name} text={text} />
      ))}
    </Card>
  )
}

/** Whether everything works, and what broke. It never says what anybody did. */
export function Health() {
  return (
    <ControlPage
      title="Health"
      text={healthTitle(useReports()) || 'Looking it up'}
      parts={[
        { key: 'now', node: <RightNow /> },
        { key: 'reports', node: <ReportsCard /> },
        { key: 'lately', side: 'right', node: <Lately /> },
      ]}
    />
  )
}

const styles = StyleSheet.create({ week: { marginTop: 12 } })
