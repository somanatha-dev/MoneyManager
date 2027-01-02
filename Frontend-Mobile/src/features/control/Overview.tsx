import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Card, RowItem, Tile } from '@/components/cards'
import { DayBars } from '@/components/charts/DayBars'
import { Segments } from '@/components/controls'
import { Text } from '@/components/Text'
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
  type OverviewData,
} from '@/domain/overview.js'
import { UpdateCard } from '@/features/home/UpdateCard'
import { Promised } from '@/features/profile/PersonRow'
import { useApp } from '@/state/app'
import { useRelease } from '@/state/release'
import { useColors } from '@/theme/ThemeProvider'
import { display } from '@/theme/type'
import { ControlPage } from './ControlPage'
import { Meter } from './Meter'
import { useOverview } from './useOverview'

type Shown = { data: OverviewData }

/** Each leads to where something can be done about it. */
function Look({ data }: Shown) {
  const { navigate, open } = useApp()
  return (
    <Card style={{ paddingBottom: 8 }}>
      <Text kind="heading" accessibilityRole="header">
        Needs a look
      </Text>
      {lookRows(data).map(({ id, icon, title, text, page, person }, i) => (
        <RowItem
          key={id + (person ?? '')}
          first={!i}
          lead={<Tile icon={icon} tone="warn" />}
          title={title}
          text={text}
          arrow
          onPress={() => (person ? open('person', { id: person }) : page && navigate(page))}
        />
      ))}
    </Card>
  )
}

function People({ data }: Shown) {
  const { today } = useApp()
  const c = useColors()
  const [name, setName] = useState(chartNames[0]!)
  const [picked, pick] = useState<number | null>(null)
  const { points, axis } = peopleChart(data, today, name === chartNames[1])
  const point = picked != null ? points[picked] : undefined
  const count = point ? (point.amount ?? 0) : data.people.week
  const since = sinceText(data, today)
  return (
    <Card>
      <Text kind="heading" accessibilityRole="header">
        People
      </Text>
      <Text accessibilityLiveRegion="polite" style={[display(44, -0.045, 1.25), styles.figure]}>
        {count}
        <Text color="muted" style={display(17, -0.01)}>
          {(count === 1 ? ' person' : ' people') + (point ? ', ' + point.name : ' in the last 7 days')}
        </Text>
      </Text>
      <DayBars {...{ points, axis, picked, pick }} fmt={peopleText} name="How many people used the app" height={150} />
      <View style={styles.choice}>
        <Segments
          label="What the chart shows"
          values={chartNames}
          value={name}
          select={(next) => {
            pick(null)
            setName(next)
          }}
        />
      </View>
      <View style={styles.facts}>
        {peopleFacts(data).map(([title, value]) => (
          <View key={title} accessible style={[styles.fact, { backgroundColor: c.raised }]}>
            <Text kind="small" numberOfLines={1} adjustsFontSizeToFit>
              {title}
            </Text>
            <Text style={display(25, -0.02, 1.2)}>{value}</Text>
          </View>
        ))}
      </View>
      {!!since && (
        <Text kind="sub" style={{ marginTop: 12 }}>
          {since}
        </Text>
      )}
    </Card>
  )
}

/** Only of those who said yes, and never a number that would tell on somebody. */
function Parts({ data }: Shown) {
  return (
    <Card>
      <Text kind="heading" accessibilityRole="header">
        What they use
      </Text>
      <Text kind="sub">{partsNote(data)}</Text>
      {partRows(data).map(({ id, count, ...row }) => (
        <Meter key={id} {...row} few={count === null} />
      ))}
    </Card>
  )
}

function Free({ data }: Shown) {
  return (
    <Card>
      <Text kind="heading" accessibilityRole="header">
        What is free
      </Text>
      <Text kind="sub">For everybody together. When one is used up, only that part rests.</Text>
      {meterRows(data).map((row) => (
        <Meter key={row.name} {...row} />
      ))}
    </Card>
  )
}

/** Whether anything needs a look, and how the app is used. Totals only: who did what is not in them. */
export function Overview() {
  const { data, problem } = useOverview()
  const { newer } = useRelease()
  return (
    <ControlPage
      title="Overview"
      text={overviewTitle(data) || problem || 'Looking it up'}
      parts={[
        newer && { key: 'update', side: 'both', node: <UpdateCard release={newer} /> },
        !!data && lookRows(data).length > 0 && { key: 'look', side: 'both', node: <Look data={data} /> },
        !!data && { key: 'people', node: <People data={data} /> },
        !!data && { key: 'parts', side: 'right', node: <Parts data={data} /> },
        !!data && { key: 'free', node: <Free data={data} /> },
        !!data && {
          key: 'note',
          side: 'right',
          node: (
            <Promised icon="shield">
              These are totals. What one person uses is never shown, and nothing here is about money.
            </Promised>
          ),
        },
      ]}
    />
  )
}

const styles = StyleSheet.create({
  figure: { fontVariant: ['proportional-nums'] },
  choice: { marginTop: 10 },
  facts: { flexDirection: 'row', gap: 8, marginTop: 14 },
  fact: { flex: 1, minWidth: 0, paddingVertical: 11, paddingHorizontal: 12, borderRadius: 20 },
})
