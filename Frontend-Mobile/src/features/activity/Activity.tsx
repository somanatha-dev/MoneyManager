import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { Button, Chip, Chips, IconButton } from '@/components/buttons'
import { Card, Empty, Standout, Strip } from '@/components/cards'
import { Swatch } from '@/components/charts/parts'
import { DayGroup } from '@/components/entries'
import { ListPage, MonthButton, PageHead } from '@/components/Page'
import { Text } from '@/components/Text'
import { entryCount } from '@/components/words'
import { clearFilters, filterChips } from '@/domain/filters.js'
import { spentByCategory } from '@/domain/insights.js'
import { during, earlier, expenses, findMatches, lastDay, sum } from '@/domain/model.js'
import { initialFilters, useApp } from '@/state/app'
import { rise } from '@/theme/motion'
import { useColors } from '@/theme/ThemeProvider'
import { useLayout } from '@/theme/useLayout'
import type { Row } from '@/types'
import { Calendar } from './Calendar'

function HeatLegend() {
  const { heat } = useColors()
  const { narrow } = useLayout()
  if (narrow) return null
  return (
    <View style={styles.legend} aria-hidden importantForAccessibility="no-hide-descendants">
      {heat.slice(1).map(({ fill }) => (
        <Swatch key={fill} color={fill} />
      ))}
      <Text kind="small" tight>
        More
      </Text>
    </View>
  )
}

function groupByDay(rows: Row[]) {
  const days = new Map<string, Row[]>()
  for (const row of rows) days.set(row.date, [...(days.get(row.date) || []), row])
  return [...days].map(([day, list]) => ({ day, rows: list }))
}

export function Activity() {
  const { assist, db, data, month, today, fmt, filters, setFilters, prefs, open, selectDay, goMonth } = useApp()
  const { columns, width } = useLayout()
  const [picked, setPicked] = useState<string | null>(null)
  const { cat, type, level, bill } = filters
  const filtered = Object.entries(filters).some(([key, value]) => key !== 'cat' && value !== '')
  const from = filters.from || month + '-01'
  const to = filters.to || earlier(today, lastDay(month))
  const rows = findMatches(during(db.rows, from, to), db, filters, prefs.hidden)
  const everyday = expenses(data.rows).filter((row) => !row.fixed && (!cat || row.cat === cat))
  const top = spentByCategory(
    db,
    expenses(data.rows).filter((row) => !row.fixed)
  ).slice(0, 2)
  const [highest] = groupByDay(everyday).sort((a, b) => sum(b.rows) - sum(a.rows))
  // Picking another month makes the picked day stale.
  const day = picked?.startsWith(month) ? picked : null
  // A category that has its own button above needs no second one here.
  const applied = filterChips({ ...filters, ...((filters.from || filters.to) && { from, to }) }, db, today).filter(
    ({ drop }) => drop[0] !== 'cat' || !top.some(({ id }) => id === cat)
  )
  const oneDay = !!day && !filtered

  function pick(next: string) {
    if (next === day) {
      setPicked(null)
      goMonth(month)
      return
    }
    setPicked(next)
    selectDay(next)
    if (columns === 1) open('review', { date: next })
  }
  const showCategory = (id: string) => setFilters({ ...filters, cat: id })

  const calendar = (
    <Animated.View entering={rise(0)}>
      <Standout
        strip={
          <Strip
            label="Show"
            buttons={[
              { title: 'All', on: !cat && !filtered, onPress: () => setFilters(initialFilters) },
              ...top.map(({ id, name: title }) => ({
                key: id,
                title,
                on: cat === id,
                onPress: () => showCategory(cat === id ? '' : id),
              })),
              { title: 'Filters', on: filtered, onPress: () => open('filters') },
            ]}
          />
        }
      >
        <View style={styles.month}>
          <Text kind="sub">{cat ? db.cats.find((item) => item.id === cat)?.name : 'Everyday'} in</Text>
          <MonthButton />
        </View>
        <View style={styles.total}>
          <Text kind="figure">{fmt(sum(everyday))}</Text>
          {!prefs.hidden && <HeatLegend />}
        </View>
        <Calendar rows={everyday} picked={day} pick={pick} roomy={columns === 2 && width >= 1100} />
      </Standout>
    </Animated.View>
  )
  const tools = assist?.activity({ rows, from, to, filters })
  const chips = applied.length > 0 && (
    <Chips>
      {applied.map(({ label, drop }) => (
        <Chip
          key={drop[0]}
          after="close"
          label={'Remove ' + label}
          onPress={() => setFilters(clearFilters(filters, drop))}
        >
          {label}
        </Chip>
      ))}
    </Chips>
  )
  const found = filtered && (
    <Text kind="sub" style={styles.found}>
      {entryCount(rows.length)}
      {type || cat || level || bill ? ', ' + fmt(sum(rows)) : ''}
    </Text>
  )
  return (
    <ListPage
      head={
        <PageHead title="Activity">
          <IconButton icon="search" label="Search" onPress={() => open('search')} />
        </PageHead>
      }
      intro={calendar}
      note={
        (chips || tools || found) && (
          <>
            {chips}
            {tools}
            {found}
          </>
        )
      }
      data={oneDay ? [{ day, rows: rows.filter((row) => row.date === day) }] : groupByDay(rows)}
      keyOf={(group) => group.day}
      render={(group) => <DayGroup {...group} highest={!filtered && group.day === highest?.day} />}
      empty={
        <Card>
          <Empty icon="search">
            {filtered || cat ? 'Nothing matches. Try another word or filter.' : 'Nothing is recorded this month.'}
          </Empty>
        </Card>
      }
      end={oneDay ? <Button onPress={() => pick(day)}>Show every day</Button> : undefined}
    />
  )
}

const styles = StyleSheet.create({
  month: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: -8 },
  total: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  found: { paddingHorizontal: 14 },
})
