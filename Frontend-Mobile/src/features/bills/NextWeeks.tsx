import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Card } from '@/components/cards'
import { Text } from '@/components/Text'
import { nextPayday } from '@/domain/allowance.js'
import { datePart, effective, label } from '@/domain/model.js'
import { useApp } from '@/state/app'
import { useColors } from '@/theme/ThemeProvider'

const length = 35
const line = 102
const gapBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000)

/** Large tablets: today, payday and every bill on one line of 35 days. */
export function NextWeeks() {
  const { db, items, today, fmt } = useApp()
  const c = useColors()
  const [width, setWidth] = useState(0)
  const payday = nextPayday(db, today)
  const salary = payday && effective(db.rates, datePart(payday)).salary
  const points = [
    { day: today, name: 'Today', text: label(today), kind: 'now' },
    ...items
      .filter((item) => item.due > today)
      .map((item) => ({
        day: item.due,
        name: item.b.name,
        text: item.amount ? (item.estimate ? 'about ' : '') + fmt(item.amount) : 'no price yet',
        kind: 'bill',
      })),
    ...(payday ? [{ day: payday, name: 'Payday', text: salary ? fmt(salary, true) : '', kind: 'pay' }] : []),
  ]
    .map((point) => ({ ...point, at: gapBetween(today, point.day), low: false }))
    .filter((point) => point.at <= length)
    .sort((a, b) => a.at - b.at)
  // Close neighbours take the upper line, so their names never touch.
  for (let i = 1; i < points.length; i++) points[i].low = points[i].at - points[i - 1].at < 5 && !points[i - 1].low
  const x = (at: number) => (at / length) * width
  return (
    <Card>
      <Text kind="heading">The next five weeks</Text>
      <View style={styles.line} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
        <View style={[styles.track, { backgroundColor: c.raisedMore }]} />
        {!!payday && (
          <View
            style={[styles.track, { right: undefined, width: x(gapBetween(today, payday)), backgroundColor: c.good }]}
          />
        )}
        {Array.from({ length: length + 1 }, (_, i) => (
          <View key={i} style={[styles.tick, { left: x(i), height: i % 7 ? 5 : 11, backgroundColor: c.muted }]} />
        ))}
        {points.map((point) => {
          const ink = point.kind === 'pay' ? c.good : point.kind === 'now' ? c.accentText : c.ink
          return (
            <View key={point.name + point.day}>
              {point.low && <View style={[styles.stem, { left: x(point.at), backgroundColor: c.line }]} />}
              <View
                style={[
                  styles.words,
                  { top: point.low ? 6 : 52 },
                  point.at > length - 5
                    ? { right: width - x(point.at) - 10, alignItems: 'flex-end' }
                    : { left: x(point.at) - 8 },
                ]}
              >
                <Text kind="label" numberOfLines={1} style={{ color: ink }}>
                  {point.name}
                </Text>
                <Text kind="small" numberOfLines={1}>
                  {point.text}
                </Text>
              </View>
              <View style={[styles.dot, { left: x(point.at) - 7, borderColor: c.card, backgroundColor: ink }]} />
            </View>
          )
        })}
      </View>
    </Card>
  )
}

const styles = StyleSheet.create({
  line: { height: 124, marginHorizontal: 18 },
  track: { position: 'absolute', top: line, left: 0, right: 0, height: 3, borderRadius: 2 },
  tick: { position: 'absolute', top: line + 7, width: 1.5, opacity: 0.35 },
  stem: { position: 'absolute', top: 46, width: 1.5, height: 50 },
  words: { position: 'absolute' },
  dot: { position: 'absolute', top: line - 5, width: 13, height: 13, borderRadius: 7, borderWidth: 3 },
})
