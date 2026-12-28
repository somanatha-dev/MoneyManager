import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { GestureDetector } from 'react-native-gesture-handler'
import Animated, { FadeIn } from 'react-native-reanimated'
import { advance, datePart, dayOf, days, label, lastDay, shift, weekStart } from '@/domain/model.js'
import { useSwipe } from '@/lib/useSwipe'
import { useApp } from '@/state/app'
import type { SheetOptions } from '@/state/sheets'
import { useColors } from '@/theme/ThemeProvider'
import { fonts } from '@/theme/type'
import { Chip, Chips, IconButton } from '../buttons'
import { Icon } from '../Icon'
import { Press } from '../Press'
import { Sheet } from '../Sheet'
import { Text } from '../Text'
import { MonthGrid } from './MonthGrid'

export const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

/** The days of a month in rows of seven, Monday first. Empty cells keep the shape. */
export function monthRows(month: string) {
  const first = dayOf(month, 1)
  const before = Math.round((Date.parse(first) - Date.parse(weekStart(first))) / 864e5)
  const cells = [...Array(before).fill(''), ...Array.from({ length: days(month) }, (_, i) => dayOf(month, i + 1))]
  while (cells.length % 7) cells.push('')
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7) as string[])
}

export function DateSheet({
  title,
  value,
  min = '2000-01-01',
  max = '2099-12-31',
  optional,
  choose,
}: SheetOptions['date']) {
  const { today, close } = useApp()
  const c = useColors()
  const start = value || (today > max ? max : today < min ? min : today)
  const [month, setMonth] = useState(datePart(start))
  const [years, showYears] = useState(false)
  const move = (by: number) => {
    const next = advance(month, by)
    if (dayOf(next, 1) <= max && lastDay(next) >= min) setMonth(next)
  }
  const swipe = useSwipe(
    () => move(-1),
    () => move(1)
  )
  const pick = (day: string) => {
    choose(day)
    close()
  }
  const off = (day: string) => day < min || day > max
  const quick = [
    ['Today', today],
    ['Yesterday', shift(today, -1)],
    ['Tomorrow', shift(today, 1)],
  ].filter(([, day]) => !off(day))
  return (
    <Sheet title={title}>
      <View style={styles.head}>
        <Press
          label={label(month, { month: 'long', year: 'numeric' }) + ', choose another month'}
          onPress={() => showYears(!years)}
          style={styles.month}
        >
          <Text kind="headingSmall">{label(month, { month: 'long', year: 'numeric' })}</Text>
          <Icon name={years ? 'up' : 'down'} size={18} />
        </Press>
        {!years && (
          <View style={{ flexDirection: 'row' }}>
            <IconButton icon="left" label="Earlier month" disabled={dayOf(month, 1) <= min} onPress={() => move(-1)} />
            <IconButton icon="right" label="Later month" disabled={lastDay(month) >= max} onPress={() => move(1)} />
          </View>
        )}
      </View>
      {years ? (
        <MonthGrid
          value={month}
          min={min}
          max={max}
          choose={(next) => {
            setMonth(next)
            showYears(false)
          }}
        />
      ) : (
        <GestureDetector gesture={swipe}>
          <View collapsable={false} style={{ gap: 2 }}>
            <View style={styles.row}>
              {weekdays.map((name) => (
                <Text key={name} kind="small" center style={styles.cell}>
                  {name}
                </Text>
              ))}
            </View>
            {/* Six rows, so the sheet keeps its height from month to month. */}
            <Animated.View key={month} entering={FadeIn.duration(180)} style={styles.days}>
              {monthRows(month).map((row, i) => (
                <View key={i} style={styles.row}>
                  {row.map((day, j) => {
                    const on = day === value
                    return (
                      <View key={day || j} style={styles.cell}>
                        {day !== '' && (
                          <Press
                            label={label(day, { weekday: 'long', day: 'numeric', month: 'long' })}
                            selected={on}
                            disabled={off(day)}
                            haptic="select"
                            onPress={() => pick(day)}
                            style={[
                              styles.day,
                              on && { backgroundColor: c.select },
                              day === today && !on && { borderWidth: 1.5, borderColor: c.accentText },
                            ]}
                          >
                            <Text
                              maxFontSizeMultiplier={1.15}
                              style={{
                                color: on ? c.onSelect : off(day) ? c.muted : c.ink,
                                opacity: off(day) ? 0.5 : 1,
                                fontFamily: on ? fonts.strong : fonts.medium,
                              }}
                            >
                              {Number(day.slice(-2))}
                            </Text>
                          </Press>
                        )}
                      </View>
                    )
                  })}
                </View>
              ))}
            </Animated.View>
          </View>
        </GestureDetector>
      )}
      <Chips style={{ marginTop: 10 }}>
        {quick.map(([name, day]) => (
          <Chip key={name} on={day === value} onPress={() => pick(day)}>
            {name}
          </Chip>
        ))}
        {optional && !!value && <Chip onPress={() => pick('')}>No date</Chip>}
      </Chips>
    </Sheet>
  )
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48 },
  month: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
  row: { flexDirection: 'row' },
  days: { minHeight: 6 * 46 + 10, gap: 2 },
  cell: { flex: 1, alignItems: 'center' },
  day: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
})
