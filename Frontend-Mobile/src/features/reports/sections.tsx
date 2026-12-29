import { StyleSheet, View } from 'react-native'
import { Empty, RowItem } from '@/components/cards'
import { SplitBar, Swatch } from '@/components/charts/parts'
import { Press } from '@/components/Press'
import { Text } from '@/components/Text'
import { expenses, levels, names, sum } from '@/domain/model.js'
import { useApp } from '@/state/app'
import { useColors } from '@/theme/ThemeProvider'
import { display } from '@/theme/type'
import { useLayout } from '@/theme/useLayout'
import type { Row, Summary } from '@/types'
import { FlowChart } from './FlowChart'
import { flowParts } from './story'

type Props = { data: Summary; range?: { from: string; to: string } }

/** Everything spent, split by how necessary it was. `range` limits the lists it opens. */
export function NeedsSplit({ data, range }: Props) {
  const { fmt, open, prefs } = useApp()
  const c = useColors()
  const { narrow } = useLayout()
  const rows: Row[] = expenses(data.rows)
  if (!rows.length) return <Empty icon="pie">Nothing spent yet.</Empty>
  const parts = levels.map((name, level) => ({
    key: name,
    value: sum(rows.filter((row) => row.level === level)) as number,
    color: c.levels[level],
  }))
  return (
    <View>
      <SplitBar parts={parts} hidden={prefs.hidden} />
      <View style={styles.legend}>
        {parts.map(({ key, value, color }, level) => (
          <Press
            key={key}
            label={key + ', ' + fmt(value)}
            onPress={() => open('priority', { level, ...range })}
            style={[styles.item, level === 2 && styles.last]}
          >
            <View style={styles.name}>
              <Swatch color={color} />
              <Text kind="small" style={narrow && { fontSize: 12.5 }}>
                {key}
              </Text>
            </View>
            <Text numberOfLines={1} adjustsFontSizeToFit style={display(19, -0.02, 1.3)}>
              {fmt(value)}
            </Text>
          </Press>
        ))}
      </View>
    </View>
  )
}

/** Where the money went, as ribbons and as a list. */
export function FlowSummary({ data, range }: Props) {
  const { fmt, open, prefs } = useApp()
  const { incoming, outgoing } = flowParts(data, useColors())
  if (!incoming.length) return <Empty icon="flow">No money moved.</Empty>
  return (
    <View>
      {!prefs.hidden && <FlowChart incoming={incoming} outgoing={outgoing} />}
      {outgoing.map(({ key, name, value, type, color }, i) => (
        <RowItem
          key={key}
          first={!i}
          style={styles.row}
          lead={<Swatch color={color} />}
          title={name}
          amount={fmt(value)}
          onPress={type && (() => open('list', { type, title: names[type], ...range }))}
        />
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  legend: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginTop: 8, marginBottom: 4 },
  item: { flexShrink: 1, minHeight: 48 },
  last: { alignItems: 'flex-end' },
  name: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  row: { minHeight: 48, paddingVertical: 4 },
})
