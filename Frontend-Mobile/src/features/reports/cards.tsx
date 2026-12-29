import { StyleSheet, View } from 'react-native'
import { TextButton } from '@/components/buttons'
import { Between, Card, CardHead, Empty } from '@/components/cards'
import { Legend, SplitBar } from '@/components/charts/parts'
import { Entries } from '@/components/entries'
import { Press } from '@/components/Press'
import { Text } from '@/components/Text'
import { spentByCategory, topLeak } from '@/domain/insights.js'
import { expenses, label, levels, sum } from '@/domain/model.js'
import { useApp } from '@/state/app'
import { useColors } from '@/theme/ThemeProvider'
import type { Period, Summary } from '@/types'
import { FlowSummary, NeedsSplit } from './sections'
import {
  avoidableStory,
  categoryChanges,
  changeStory,
  incomeStory,
  previousName,
  type Change,
  type Kind,
} from './story'

type Range = { from: string; to: string }
type CardProps = { data: Summary; range: Range }

function Title({ children, text }: { children: string; text?: string }) {
  return (
    <View style={{ marginBottom: 14 }}>
      <Text kind="heading" accessibilityRole="header">
        {children}
      </Text>
      {!!text && (
        <Text kind="sub" style={{ marginTop: 4 }}>
          {text}
        </Text>
      )}
    </View>
  )
}

export function NeedsCard({ data, range }: CardProps) {
  const { db, fmt, prefs, assist } = useApp()
  const rows = expenses(data.rows)
  const leak = topLeak(db, rows)
  const biggest = rows
    .filter((row) => row.level === 2)
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 3)
  return (
    <Card>
      <Title text={leak && !prefs.hidden ? avoidableStory(rows, leak) : undefined}>
        {leak ? `${fmt(leak.total)} you marked unnecessary` : 'Nothing marked unnecessary'}
      </Title>
      <NeedsSplit data={data} range={range} />
      {biggest.length > 0 && <Entries rows={biggest} brief />}
      {assist?.reports({ period: range, rows })}
    </Card>
  )
}

export function CategoryCard({ data, range }: CardProps) {
  const { db, fmt, open, prefs } = useApp()
  const c = useColors()
  const rows = expenses(data.rows)
  const groups = spentByCategory(db, rows)
  return (
    <Card>
      <CardHead title="By category">
        {groups.length > 0 && (
          <TextButton onPress={() => open('list', { ...range, type: 'expense', title: 'Everything you spent' })}>
            See all
          </TextButton>
        )}
      </CardHead>
      <View style={{ marginBottom: 6 }}>
        <Legend items={levels.map((name, level) => [name, c.levels[level]])} />
      </View>
      {groups.map((cat) => {
        const own = rows.filter((row) => row.cat === cat.id)
        const wide = prefs.hidden ? 100 : Math.max(6, (100 * cat.amount) / groups[0].amount)
        return (
          <Press
            key={cat.id}
            shrink={1}
            label={cat.name + ', ' + fmt(cat.amount)}
            onPress={() => open('breakdown', { ...range, cat: cat.id, level: '' })}
            style={styles.category}
          >
            <Between>
              <Text kind="name" style={{ flex: 1 }}>
                {cat.name}
              </Text>
              <Text kind="amount">{fmt(cat.amount)}</Text>
            </Between>
            <View style={{ width: `${wide}%` }}>
              <SplitBar
                thin
                hidden={prefs.hidden}
                parts={levels.map((name, level) => ({
                  key: name,
                  value: sum(own.filter((row) => row.level === level)),
                  color: c.levels[level],
                }))}
              />
            </View>
          </Press>
        )
      })}
      {!groups.length && <Empty icon="pie">Nothing spent yet.</Empty>}
    </Card>
  )
}

export function FlowCard({ data, range }: CardProps) {
  const { fmt, open } = useApp()
  return (
    <Card>
      <Title text={incomeStory(data, fmt)}>
        {data.cash < 0 ? `You were ${fmt(-data.cash)} short` : `${fmt(data.cash)} is still yours`}
      </Title>
      <FlowSummary data={data} range={range} />
      <TextButton onPress={() => open('cash', range)}>See every step</TextButton>
    </Card>
  )
}

/** Growth to the right of the line, savings to the left. */
function ChangeRow({ change, scale, range, first }: { change: Change; scale: number; range: Range; first: boolean }) {
  const { fmt, open, prefs } = useApp()
  const c = useColors()
  const { cat, now, then, gap } = change
  const size = prefs.hidden ? 0 : (Math.abs(gap) / scale) * 100
  const amount = gap ? (gap > 0 ? '+' : '−') + fmt(Math.abs(gap)) : 'Same'
  return (
    <Press
      shrink={1}
      label={`${cat.name}, ${amount}, ${fmt(then)} to ${fmt(now)}`}
      onPress={() => open('breakdown', { ...range, cat: cat.id, level: '' })}
      style={[styles.change, !first && { borderTopWidth: 1, borderColor: c.line }]}
    >
      <View style={styles.changeText}>
        <Text kind="name" numberOfLines={1}>
          {cat.name}
        </Text>
        <Text kind="small" numberOfLines={2}>
          {`${fmt(then)} to ${fmt(now)}`}
        </Text>
      </View>
      <View style={styles.bars}>
        <View style={styles.less}>
          {gap < 0 && <View style={[styles.lessBar, { width: `${size}%`, backgroundColor: c.flow.left }]} />}
        </View>
        <View style={[styles.axis, { backgroundColor: c.line }]} />
        <View style={styles.more}>
          {gap > 0 && <View style={[styles.moreBar, { width: `${size}%`, backgroundColor: c.barOver }]} />}
        </View>
      </View>
      <Text kind="amount" style={styles.changeAmount}>
        {amount}
      </Text>
    </Press>
  )
}

type CompareProps = { data: Summary; previous: Summary; period: Period; kind: Kind }

export function CompareCard({ data, previous, period, kind }: CompareProps) {
  const { db, fmt, open } = useApp()
  const gap = data.expense - previous.expense
  const before = previousName(kind, period)
  const changes = categoryChanges(db, data.rows, previous.rows)
  const scale = Math.max(1, ...changes.map((change) => Math.abs(change.gap)))
  const { from, to, prevFrom, prevTo } = period
  return (
    <Card>
      <Title text={changeStory(changes)}>
        {!previous.expense
          ? 'Nothing earlier to compare'
          : gap
            ? `${fmt(Math.abs(gap))} ${gap > 0 ? 'more' : 'less'} than ${before}`
            : `The same as ${before}`}
      </Title>
      {changes.slice(0, 7).map((change, i) => (
        <ChangeRow key={change.cat.id} first={!i} {...{ change, scale }} range={{ from, to }} />
      ))}
      {!changes.length && <Empty icon="bars">Nothing spent in either.</Empty>}
      <TextButton onPress={() => open('dayList', { from: prevFrom, to: prevTo })}>
        {`${label(prevFrom)} to ${label(prevTo)}: ${fmt(previous.expense)}`}
      </TextButton>
    </Card>
  )
}

const styles = StyleSheet.create({
  category: { minHeight: 62, gap: 6, paddingTop: 9, paddingBottom: 6 },
  change: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 66, paddingVertical: 9 },
  changeText: { width: '37%' },
  changeAmount: { minWidth: 72, textAlign: 'right', fontSize: 16.5 },
  bars: { flex: 1, flexDirection: 'row', alignItems: 'center', height: 24 },
  axis: { width: 2, height: 24 },
  less: { flex: 1, height: 14, flexDirection: 'row', justifyContent: 'flex-end' },
  more: { flex: 1.6, height: 14, flexDirection: 'row' },
  lessBar: { minWidth: 4, borderTopLeftRadius: 5, borderBottomLeftRadius: 5 },
  moreBar: { minWidth: 4, borderTopRightRadius: 5, borderBottomRightRadius: 5 },
})
