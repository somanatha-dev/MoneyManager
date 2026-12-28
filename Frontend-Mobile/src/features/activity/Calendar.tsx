import { StyleSheet, View } from 'react-native'
import { GestureDetector } from 'react-native-gesture-handler'
import { Icon } from '@/components/Icon'
import { monthRows, weekdays } from '@/components/pickers/DateSheet'
import { Press } from '@/components/Press'
import { Text } from '@/components/Text'
import { billIcon } from '@/domain/billCards.js'
import { openLoans } from '@/domain/insights.js'
import { advance, dayOf, days, during, label, sum } from '@/domain/model.js'
import { useSwipe } from '@/lib/useSwipe'
import { useApp } from '@/state/app'
import { useColors } from '@/theme/ThemeProvider'
import { fonts } from '@/theme/type'
import type { Row } from '@/types'

type Coming = { name: string; icon: string }

/** Steps of colour, not exact proportions. 0 is a day without spending. */
const heat = (amount: number, top: number) => (amount ? Math.min(4, Math.ceil((amount / top) * 4.6) || 1) : 0)

type DayProps = {
  day: string
  amount: number
  top: number
  coming: Coming[]
  picked: boolean
  pick: () => void
  /** Enough width to show amounts too. */
  roomy: boolean
}

function Day({ day, amount, top, coming, picked, pick, roomy }: DayProps) {
  const { db, today, fmt, prefs } = useApp()
  const c = useColors()
  const future = day > today
  const unchecked = !future && !db.reviewed[day] && day >= db.start
  const ask = unchecked && !amount
  const look = c.heat[prefs.hidden ? 0 : heat(amount, top)]
  const ink = future ? c.muted : ask ? c.warn : look.ink
  const ring = picked ? c.accent : day === today ? c.ink : null
  const words = [
    label(day, { weekday: 'long', day: 'numeric', month: 'long' }),
    future ? coming.map((item) => item.name).join(', ') : fmt(amount),
    unchecked ? 'to check' : '',
  ]
  return (
    <Press
      label={words.filter(Boolean).join(', ')}
      disabled={future}
      selected={picked}
      haptic="select"
      shrink={0.92}
      onPress={pick}
      style={[
        styles.day,
        roomy && styles.roomyDay,
        !future && !ask && { backgroundColor: look.fill },
        ask && { borderWidth: 2, borderColor: c.warn },
        ring && { boxShadow: `0 0 0 2px ${c.card}, 0 0 0 4px ${ring}` },
      ]}
    >
      <Text tight style={[styles.number, { color: ink, fontFamily: future ? fonts.medium : fonts.strong }]}>
        {Number(day.slice(-2))}
      </Text>
      {future
        ? coming.slice(0, 1).map((item) => <Icon key={item.name} name={item.icon} size={16} color={c.bill} />)
        : roomy &&
          amount > 0 &&
          !prefs.hidden && (
            <Text
              maxFontSizeMultiplier={1}
              numberOfLines={1}
              adjustsFontSizeToFit
              style={[styles.amount, { color: ink }]}
            >
              {fmt(amount)}
            </Text>
          )}
      {ask && (
        <View style={[styles.ask, { backgroundColor: c.warn }]}>
          <Text maxFontSizeMultiplier={1} style={[styles.askText, { color: c.sheet }]}>
            ?
          </Text>
        </View>
      )}
      {unchecked && amount > 0 && <View style={[styles.dot, { backgroundColor: c.warn }]} />}
    </Press>
  )
}

type CalendarProps = { rows: Row[]; picked: string | null; pick: (day: string) => void; roomy: boolean }

/** The month as a heat map. Swipe sideways for another month. */
export function Calendar({ rows, picked, pick, roomy }: CalendarProps) {
  const { db, items, month, goMonth } = useApp()
  const swipe = useSwipe(
    () => goMonth(advance(month, -1)),
    () => goMonth(advance(month, 1))
  )
  const amounts = new Map(
    Array.from({ length: days(month) }, (_, i) => dayOf(month, i + 1)).map((day) => [day, sum(during(rows, day, day))])
  )
  // One very expensive day should not turn every other day pale.
  const spent = [...amounts.values()].filter(Boolean).sort((a, b) => a - b)
  const top = spent[Math.floor(spent.length * 0.85)] || 1
  const loans = openLoans(db)
  const comingOn = (day: string): Coming[] => [
    ...items.filter((item) => item.due === day).map((item) => ({ name: item.b.name, icon: billIcon(item.b) })),
    ...loans.filter((loan) => loan.due === day).map((loan) => ({ name: loan.note, icon: 'user' })),
  ]
  return (
    <GestureDetector gesture={swipe}>
      <View collapsable={false} style={styles.calendar}>
        <View style={styles.row}>
          {weekdays.map((name) => (
            <Text key={name} kind="small" center tight style={styles.weekday}>
              {name}
            </Text>
          ))}
        </View>
        {monthRows(month).map((row, i) => (
          <View key={i} style={styles.row}>
            {row.map((day, j) =>
              day ? (
                <Day
                  key={day}
                  {...{ day, top, roomy }}
                  amount={amounts.get(day) || 0}
                  coming={comingOn(day)}
                  picked={picked === day}
                  pick={() => pick(day)}
                />
              ) : (
                <View key={j} style={styles.gap} />
              )
            )}
          </View>
        ))}
      </View>
    </GestureDetector>
  )
}

const styles = StyleSheet.create({
  calendar: { gap: 5, marginTop: 12 },
  row: { flexDirection: 'row', gap: 5 },
  weekday: { flex: 1 },
  gap: { flex: 1 },
  day: { flex: 1, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center', gap: 1 },
  roomyDay: { height: 64, borderRadius: 18 },
  number: { fontSize: 15, lineHeight: 20 },
  amount: { fontFamily: fonts.strong, fontSize: 13, lineHeight: 17 },
  ask: { position: 'absolute', top: -7, right: -6, width: 18, height: 18, borderRadius: 9, alignItems: 'center' },
  askText: { fontFamily: fonts.strong, fontSize: 12, lineHeight: 18 },
  dot: { position: 'absolute', top: 5, right: 5, width: 7, height: 7, borderRadius: 4 },
})
