import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { IconButton, Links, TextButton } from '@/components/buttons'
import { Between, Standout, Strip } from '@/components/cards'
import { DayBars } from '@/components/charts/DayBars'
import { Entries } from '@/components/entries'
import { DateField, Field, FieldRow } from '@/components/fields'
import { Text } from '@/components/Text'
import { spendingGroups, type Group } from '@/domain/chartData.js'
import { planPerDay } from '@/domain/insights.js'
import { datePart, days, label, unreviewedDates } from '@/domain/model.js'
import { useApp } from '@/state/app'
import { rise } from '@/theme/motion'
import { useColors } from '@/theme/ThemeProvider'
import type { Period, Summary } from '@/types'
import { useLayout } from '@/theme/useLayout'
import { periodName, spendingStory, type Kind } from './story'

const kinds: Kind[] = ['Week', 'Month', 'Year', 'Custom']

/** Slots that have not happened yet, so a week, month or year always fills its width. */
function upcomingSlots(kind: Kind, { from }: Period, count: number): Group[] {
  const size = kind === 'Month' ? days(datePart(from)) : kind === 'Year' ? 12 : count
  return Array.from({ length: Math.max(0, size - count) }, (_, i) => ({
    a: 'later' + i,
    b: '',
    amount: null,
    future: true,
    rows: [],
  }))
}

function axisFor(kind: Kind, groups: Group[]): [number, string][] {
  const last = groups.length - 1
  if (kind === 'Week') return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((name, i) => [i, name])
  if (kind === 'Year') return ['Jan', 'Mar', 'May', 'Jul', 'Sep', 'Nov'].map((name, i) => [i * 2, name])
  if (kind === 'Month')
    return [
      [0, label(groups[0].a)],
      [7, '8'],
      [14, '15'],
      [21, '22'],
      [last, String(last + 1)],
    ]
  const start: [number, string] = [0, label(groups[0].a)]
  return last ? [start, [last, label(groups[last].a)]] : [start]
}

function PickedPeriod({ group, name }: { group: Group; name: string }) {
  const { fmt, open } = useApp()
  const { raised } = useColors()
  const oneDay = group.a === group.b
  return (
    <Animated.View key={group.a} entering={rise(0)} style={[styles.picked, { backgroundColor: raised }]}>
      <Between>
        <Text kind="name" style={{ flex: 1 }}>
          {name}
        </Text>
        <Text kind="amount">{fmt(group.amount || 0)}</Text>
      </Between>
      <Entries
        rows={group.rows.slice(0, 3)}
        dated={!oneDay}
        empty={group.checked ? 'Nothing spent.' : 'Nothing was added.'}
      />
      <TextButton
        onPress={() => (oneDay ? open('review', { date: group.a }) : open('dayList', { from: group.a, to: group.b }))}
      >
        {oneDay ? (group.checked ? 'Open this day' : 'Check this day') : 'See each day'}
      </TextButton>
    </Animated.View>
  )
}

type SpendingProps = {
  data: Summary
  period: Period
  kind: Kind
  setKind: (kind: Kind) => void
  step: (direction: 1 | -1) => void
  setCustom: (dates: string[]) => void
}

/** Everyday spending over the chosen period, as a sentence and as bars. */
export function SpendingCard({ data, period, kind, setKind, step, setCustom }: SpendingProps) {
  const { db, today, fmt, prefs, open } = useApp()
  const { columns } = useLayout()
  const [picked, pick] = useState<number | null>(null)
  const { from, to } = period
  const everyday = data.rows.filter((row) => !row.fixed)
  const groups = spendingGroups(period, kind, everyday, db.reviewed)
  const all = [...groups, ...upcomingSlots(kind, period, groups.length)]
  const single = groups[0].a === groups[0].b
  const plan = kind !== 'Year' && single ? planPerDay(data, datePart(from)) : 0
  const pending = unreviewedDates(db, from, to).filter((day) => day !== today)
  const { title, text } = spendingStory(db, data, fmt)
  const nameOf = (group: Group) =>
    group.future
      ? 'Later'
      : kind === 'Year'
        ? label(group.a, { month: 'long' })
        : group.a === group.b
          ? label(group.a, { weekday: 'long', day: 'numeric', month: 'long' })
          : `${label(group.a)} to ${label(group.b)}`
  const move = (change: () => void) => {
    pick(null)
    change()
  }
  const group = picked == null ? null : groups[picked]
  return (
    <Standout
      strip={
        <Strip
          label="Report period"
          buttons={kinds.map((name) => ({ title: name, on: kind === name, onPress: () => move(() => setKind(name)) }))}
        />
      }
    >
      <Between style={styles.period}>
        <IconButton icon="left" label="Earlier" disabled={kind === 'Custom'} onPress={() => move(() => step(-1))} />
        <Text kind="label" accessibilityLiveRegion="polite" style={{ fontSize: 15 }}>
          {periodName(period, kind, today)}
        </Text>
        <IconButton
          icon="right"
          label="Later"
          disabled={kind === 'Custom' || to >= today}
          onPress={() => move(() => step(1))}
        />
      </Between>
      {kind === 'Custom' && (
        <View style={{ marginBottom: 14 }}>
          <FieldRow>
            <Field label="From" style={{ flex: 1 }}>
              <DateField label="From" short value={from} max={to} change={(day) => move(() => setCustom([day, to]))} />
            </Field>
            <Field label="To" style={{ flex: 1 }}>
              <DateField
                label="To"
                short
                value={to}
                min={from}
                max={today}
                change={(day) => move(() => setCustom([from, day]))}
              />
            </Field>
          </FieldRow>
        </View>
      )}
      <Text kind="headline" accessibilityRole="header">
        {title}
      </Text>
      <Text color="muted" style={styles.lede}>
        {text}
      </Text>
      <DayBars
        {...{ plan, picked, fmt, pick }}
        key={kind + from + to}
        points={all.map((item) => ({ key: item.a, name: nameOf(item), amount: item.amount, future: item.future }))}
        axis={axisFor(kind, all)}
        hidden={prefs.hidden}
        name="Everyday spending"
        height={columns === 2 ? 220 : 200}
        showTop
      />
      {group ? (
        <PickedPeriod group={group} name={nameOf(group)} />
      ) : (
        <>
          <Text kind="sub" style={{ marginTop: 4 }}>
            {plan > 0 && `The dotted line is your plan of ${fmt(Math.floor(plan / 100) * 100)} a day. `}
            Bills aren’t counted.
          </Text>
          <Links>
            <TextButton onPress={() => open('dayList', { from, to })}>Every day as a list</TextButton>
            {pending.length > 0 && (
              <TextButton onPress={() => open('review', { date: pending[0] })}>
                {pending.length === 1 ? label(pending[0]) + ' to check' : pending.length + ' days to check'}
              </TextButton>
            )}
          </Links>
        </>
      )}
    </Standout>
  )
}

const styles = StyleSheet.create({
  period: { minHeight: 44, marginTop: -8, marginHorizontal: -10, marginBottom: 6 },
  lede: { marginTop: 6, marginBottom: 14 },
  picked: { marginTop: 8, paddingTop: 12, paddingHorizontal: 14, borderRadius: 20 },
})
