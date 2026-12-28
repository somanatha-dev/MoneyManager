import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { Backdrop } from '@/components/Backdrop'
import { Dial, DialCentre, DialFoot, dialRatio } from '@/components/charts/Dial'
import { Icon } from '@/components/Icon'
import { AskButton, HeadActions, useMonthName } from '@/components/Page'
import { Press } from '@/components/Press'
import { Text } from '@/components/Text'
import { nextPayday } from '@/domain/allowance.js'
import { billIcons } from '@/domain/bills.js'
import { dailyTotals, openLoans, planPerDay } from '@/domain/insights.js'
import { datePart, dayOf, days, label, lastDay } from '@/domain/model.js'
import { useApp, type AppState } from '@/state/app'
import { useTheme } from '@/theme/ThemeProvider'
import { display } from '@/theme/type'
import { useLayout } from '@/theme/useLayout'
import type { Allowance } from '@/types'

const weekday = (day: string) => label(day, { weekday: 'short', day: 'numeric', month: 'short' })

type Centre = { above?: string; figure: string; below?: string }
type Facts = Pick<AppState, 'data' | 'fmt' | 'month'> & {
  share: Allowance | null
  current: boolean
  plan: number
  pickedDay: string | null
  spent: number
}

function centreText({ share, current, data, plan, pickedDay, spent, fmt, month }: Facts): Centre {
  if (pickedDay) {
    const gap = spent - plan
    return {
      above: label(pickedDay, { weekday: 'long', day: 'numeric', month: 'short' }),
      figure: fmt(spent),
      below: !plan ? 'everyday spending' : gap > 0 ? fmt(gap) + ' over plan' : fmt(-gap) + ' under plan',
    }
  }
  if (!current)
    return {
      above: 'You spent',
      figure: fmt(data.expense),
      below: data.budget == null ? 'in ' + label(month, { month: 'long' }) : 'of your ' + fmt(data.budget) + ' limit',
    }
  if (!share) return { above: 'You’ve spent', figure: fmt(data.expense), below: 'so far this month' }
  if (share.free < 0)
    return {
      above: 'Over your limit by',
      figure: fmt(-share.free),
      below: `${share.left} ${share.left === 1 ? 'day' : 'days'} to go`,
    }
  return {
    above: 'You can spend',
    figure: fmt(share.daily),
    below: share.lastDayOnly ? 'on the last day' : 'a day until ' + (share.untilPayday ? 'payday' : label(share.last)),
  }
}

type HeroProps = {
  share: Allowance | null
  current: boolean
  first: boolean
  picked: number | null
  pick: (index: number | null) => void
  /** The money card, which sits across the lower edge. */
  children: ReactNode
}

/** The month at a glance: a dial with one spoke a day, and the money card below or beside it. */
export function Hero({ share, current, first, picked, pick, children }: HeroProps) {
  const { db, data, items, month, today, prefs, fmt, open } = useApp()
  const { hero } = useTheme()
  const { width, insets, gutter, columns, wide, narrow } = useLayout()
  const name = useMonthName()
  const beside = columns === 2
  const room = width - insets.left - insets.right - (wide ? 104 + 40 : 0)
  const dial = Math.min(beside ? (room - gutter * 2) * 0.46 : room, 430)
  const top = insets.top + (wide ? 12 : 8)

  const plan = planPerDay(data, month)
  const totals = dailyTotals(data.rows, month, today)
  const pickedDay = picked == null ? null : dayOf(month, picked + 1)
  const text = centreText({ share, current, data, plan, pickedDay, fmt, month, spent: totals[picked ?? 0] || 0 })
  const payday = nextPayday(db, today)
  const inMonth = (day: string) => day > today && datePart(day) === month
  const marks = current
    ? [
        ...openLoans(db)
          .filter((loan) => inMonth(loan.due || ''))
          .map((loan) => ({ day: Number(loan.due!.slice(-2)), icon: 'user' })),
        ...items
          .filter((item) => inMonth(item.due))
          .map((item) => ({ day: Number(item.due.slice(-2)), icon: billIcons[item.b.template] })),
      ].filter((mark, i, all) => all.findIndex((other) => other.day === mark.day) === i)
    : []

  return (
    <View style={beside && !wide && styles.apart}>
      <View
        style={[
          styles.back,
          beside ? { bottom: 0 } : { height: top + 50 + dial / dialRatio + 132 },
          wide && styles.backWide,
          { backgroundColor: hero.solid },
        ]}
      >
        <Backdrop colours={hero.backdrop} />
      </View>
      <View
        style={[
          styles.top,
          {
            marginTop: top,
            paddingLeft: insets.left + (wide ? 34 : 20),
            paddingRight: insets.right + (wide ? 28 : 10),
          },
        ]}
      >
        <Press label={name + ', change month'} onPress={() => open('month')} style={styles.month}>
          <Text style={[display(narrow ? 20 : 24, -0.025), { color: hero.ink }]}>{name}</Text>
          <Icon name="down" size={20} color={hero.ink} />
        </Press>
        <View style={styles.actions}>
          <AskButton color={hero.ink} background={hero.chip} />
          {!wide && <HeadActions color={hero.ink} background={hero.chip} />}
        </View>
      </View>
      <View
        style={
          beside
            ? [styles.beside, { paddingHorizontal: gutter + (wide ? 20 : 0), paddingBottom: wide ? 44 : 30 }]
            : { paddingHorizontal: 0 }
        }
      >
        <Dial
          {...{ month, marks, picked, plan }}
          width={dial}
          name={first ? 'An empty month' : `${text.above} ${text.figure} ${text.below}`}
          spent={first ? [] : totals}
          count={days(month)}
          room={share?.daily}
          pick={first ? null : pick}
          hidden={prefs.hidden}
        >
          {first ? (
            <DialCentre width={dial} figure={'Your month\nstarts here'} />
          ) : (
            <DialCentre width={dial} {...text} />
          )}
          {first ? (
            <DialFoot width={dial} text="Everything stays on this phone" />
          ) : current ? (
            <DialFoot width={dial} title={payday ? 'Payday' : 'Month ends'} text={weekday(payday || lastDay(month))} />
          ) : null}
        </Dial>
        <View
          style={
            beside
              ? styles.side
              : { marginTop: 8, marginLeft: gutter + insets.left, marginRight: gutter + insets.right }
          }
        >
          {children}
        </View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  back: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    overflow: 'hidden',
    borderBottomLeftRadius: 36,
    borderBottomRightRadius: 36,
  },
  backWide: { top: 12, bottom: 12, left: 0, right: 16, borderRadius: 36 },
  apart: { marginBottom: 14 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 50 },
  month: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  beside: { flexDirection: 'row', alignItems: 'center', gap: 20 },
  side: { flex: 1, minWidth: 0 },
})
