import { useDeferredValue, useMemo } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedStyle, useDerivedValue, withTiming } from 'react-native-reanimated'
import { Backdrop } from '@/components/Backdrop'
import { Dial, DialCentre, DialFoot } from '@/components/charts/Dial'
import { Text } from '@/components/Text'
import { allowance, dayIsOver, untilText } from '@/domain/allowance.js'
import { dailyTotals, planPerDay } from '@/domain/insights.js'
import { datePart, days, label, lastDay, summary } from '@/domain/model.js'
import { useApp } from '@/state/app'
import { ease } from '@/theme/motion'
import { useColors, useTheme } from '@/theme/ThemeProvider'
import { display } from '@/theme/type'
import { useLayout } from '@/theme/useLayout'
import type { Row } from '@/types'

/** Whether there is a limit, and so something to say about what is left of it. */
export function useHasLimit() {
  const { db, today, time } = useApp()
  return useMemo(() => !!allowance(db, today, dayIsOver(db, today, time)), [db, today, time])
}
/** What the month looks like with this entry in it. Null when it would not change today's figures. */
function useOutcome(row: Row) {
  const { db, today, time } = useApp()
  const month = datePart(today)
  if (row.type !== 'expense' || datePart(row.date) !== month) return null
  const over = dayIsOver(db, today, time)
  const before = allowance(db, today, over)
  if (!before) return null
  const rows = [...db.rows.filter((item) => item.id !== row.id), ...(row.amount ? [row] : [])]
  const next = { ...db, rows }
  const data = summary(next, month + '-01', today)
  return { before, after: allowance(next, today, over)!, totals: dailyTotals(rows, month, today), data, month }
}

function Bar({ height, color, faint }: { height: number; color: string; faint?: boolean }) {
  const tall = useDerivedValue(() => withTiming(height, { duration: 400, easing: ease }), [height])
  const shape = useAnimatedStyle(() => ({ height: tall.get() }))
  return <Animated.View style={[styles.bar, { backgroundColor: color, opacity: faint ? 0.45 : 1 }, shape]} />
}

/** The last seven days beside the days that are left. Keys answer first, and this follows right after. */
export function AfterStrip({ row }: { row: Row }) {
  return <DaysLeft row={useDeferredValue(row)} />
}
function DaysLeft({ row }: { row: Row }) {
  const { fmt, prefs, today } = useApp()
  const c = useColors()
  const narrow = useLayout().width < 380 && styles.narrow
  const outcome = useOutcome(row)
  if (!outcome) return null
  const { after, totals } = outcome
  const recent = totals.slice(-7)
  const ahead = Math.min(4, Number(lastDay(datePart(today)).slice(-2)) - totals.length)
  const top = Math.max(1, ...recent, after.daily)
  const height = (value: number) => (prefs.hidden ? 16 : Math.max(4, (value / top) * 38))
  return (
    <View style={[styles.strip, narrow]} accessible accessibilityLiveRegion="polite">
      <View style={[styles.bars, narrow]}>
        {recent.map((value, i) => (
          <Bar key={i} height={height(value)} color={i === recent.length - 1 ? c.accent : c.bar} />
        ))}
        {Array.from({ length: ahead }, (_, i) => (
          <Bar key={'left' + i} height={height(after.daily)} color={c.flow.left} faint />
        ))}
      </View>
      <View>
        <Text style={display(19, -0.02, 1.25)}>
          {after.free < 0 ? fmt(-after.free) + ' over' : fmt(after.daily) + ' a day'}
        </Text>
        <Text kind="small">
          {after.free < 0 ? 'your limit after this' : row.amount ? 'left after this' : 'left to spend'}
        </Text>
      </View>
    </View>
  )
}

/** Large tablets: the whole month, redrawn as the amount is typed. */
export function AfterDial({ row, width }: { row: Row; width: number }) {
  return <MonthAfter row={useDeferredValue(row)} width={width} />
}
function MonthAfter({ row, width }: { row: Row; width: number }) {
  const { fmt, prefs, today } = useApp()
  const { hero } = useTheme()
  const outcome = useOutcome(row)
  if (!outcome)
    return (
      <View style={[styles.side, { width, backgroundColor: hero.solid }]}>
        <Backdrop colours={hero.backdrop} />
        <Text center style={[styles.sideText, { color: hero.muted }]}>
          This day is not in this month, so what is left of this month stays the same.
        </Text>
      </View>
    )
  const { before, after, totals, data, month } = outcome
  const less = before.daily - after.daily
  const over = after.free < 0
  const text = over
    ? { figure: fmt(-after.free), below: 'over your limit' }
    : { figure: fmt(after.daily), below: untilText(after) }
  const dial = width - 28
  return (
    <View style={[styles.side, { width, backgroundColor: hero.solid }]}>
      <Backdrop colours={hero.backdrop} />
      <Dial
        month={month}
        width={dial}
        name={`${text.figure} ${text.below}`}
        spent={totals}
        count={days(month)}
        plan={planPerDay(data, month)}
        room={after.daily}
        hidden={prefs.hidden}
      >
        <DialCentre width={dial} above={row.amount ? 'After this' : 'You can spend'} {...text} />
        <DialFoot
          width={dial}
          title={after.payday ? 'Payday' : 'Month ends'}
          text={label(after.payday || lastDay(month), { weekday: 'short', day: 'numeric', month: 'short' })}
        />
      </Dial>
      <Text center style={[styles.sideText, { color: hero.muted }]}>
        {!row.amount
          ? 'Type an amount to see what it changes.'
          : over
            ? 'This goes past your limit for the month.'
            : less > 0
              ? `That is ${fmt(less)} a day less than now.${row.date === today ? ` Today comes to ${fmt(totals.at(-1) || 0)}.` : ''}`
              : 'Your daily amount stays the same.'}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  strip: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16, marginTop: -6 },
  narrow: { gap: 7 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, height: 40 },
  bar: { width: 10, borderRadius: 5 },
  side: { justifyContent: 'center', gap: 10, paddingVertical: 40, paddingHorizontal: 14, overflow: 'hidden' },
  sideText: { alignSelf: 'center', maxWidth: 300, fontSize: 15.5, lineHeight: 22 },
})
