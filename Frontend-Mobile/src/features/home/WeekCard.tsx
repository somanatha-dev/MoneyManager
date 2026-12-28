import { useState } from 'react'
import { View } from 'react-native'
import { TextButton } from '@/components/buttons'
import { Card, CardHead } from '@/components/cards'
import { DayBars } from '@/components/charts/DayBars'
import { planPerDay, weekSoFar } from '@/domain/insights.js'
import { label, shift, sum } from '@/domain/model.js'
import { useApp } from '@/state/app'

/** The week against the one before it. Tablets have room for it. */
export function WeekCard() {
  const { db, data, date, today, month, fmt, prefs, navigate } = useApp()
  const [picked, pick] = useState<number | null>(null)
  const week = weekSoFar(db, date, today)
  const total = sum(week.rows)
  const gap = total - week.before
  const points = Array.from({ length: 7 }, (_, i) => {
    const day = shift(week.from, i)
    return {
      key: day,
      name: label(day, { weekday: 'long', day: 'numeric', month: 'long' }),
      amount: sum(week.rows.filter((row) => row.date === day)),
      future: day > today,
    }
  })
  return (
    <Card>
      <CardHead
        title={fmt(total) + ' this week'}
        text={
          picked != null
            ? `${points[picked].name}: ${fmt(points[picked].amount)}`
            : gap === 0
              ? 'The same as the week before.'
              : `${fmt(Math.abs(gap))} ${gap > 0 ? 'more' : 'less'} than the week before.`
        }
      >
        <TextButton onPress={() => navigate('Reports')}>See the week</TextButton>
      </CardHead>
      <View style={{ marginTop: 18 }}>
        <DayBars
          {...{ points, picked, pick, fmt }}
          plan={planPerDay(data, month)}
          axis={points.map((point, i) => [i, label(point.key, { weekday: 'short' })])}
          hidden={prefs.hidden}
          name="Everyday spending for each day this week"
          height={150}
          gap={21}
          showTop
        />
      </View>
    </Card>
  )
}
