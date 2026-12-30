import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { GestureDetector, useCompetingGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler'
import Animated, { useAnimatedStyle, useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { Between, Standout, Strip } from '@/components/cards'
import { Press } from '@/components/Press'
import { Text } from '@/components/Text'
import { allowance, dayIsOver, untilText } from '@/domain/allowance.js'
import { planCommand } from '@/domain/commands.js'
import { datePart, days, effective, upsert } from '@/domain/model.js'
import { feel } from '@/lib/haptics'
import { useApp } from '@/state/app'
import { ease } from '@/theme/motion'
import { useColors } from '@/theme/ThemeProvider'
import { display } from '@/theme/type'
import { useLayout } from '@/theme/useLayout'

/** Steps on either side of the saved limit. */
const reach = 20
const steps = [100, 500, 1000, 5000, 10000, 50000, 100000].map((rupees) => rupees * 100)
const stepFor = (budget: number) => steps.findLast((step) => step <= budget * 0.02) || steps[0]
const short = (value: number) => {
  const rupees = value / 100
  return rupees >= 100000 ? rupees / 100000 + 'L' : rupees >= 1000 ? rupees / 1000 + 'k' : String(rupees)
}

type ScaleProps = { value: number; change: (value: number) => void; base: number; step: number; reserve: number }

/** A ruler of amounts with a pin to drag. */
function Scale({ value, change, base, step, reserve }: ScaleProps) {
  const { fmt } = useApp()
  const c = useColors()
  const [width, setWidth] = useState(0)
  const count = reach * 2
  const low = Math.max(step, base - reach * step)
  const at = Math.max(0, Math.min(1, (value - low) / (count * step)))
  const place = useDerivedValue(() => withTiming(at * width, { duration: 160, easing: ease }), [at, width])
  const pin = useAnimatedStyle(() => ({ transform: [{ translateX: place.get() }] }))
  const under = useSharedValue(-1)

  const choose = (index: number) => {
    feel.select()
    change(Math.max(low + index * step, reserve))
  }
  const follow = ({ x }: { x: number }) => {
    'worklet'
    const index = Math.round(Math.max(0, Math.min(1, x / width)) * count)
    if (index === under.get()) return
    under.set(index)
    scheduleOnRN(choose, index)
  }
  const begin = (touch: { x: number }) => {
    'worklet'
    under.set(-1)
    follow(touch)
  }
  const enabled = width > 0
  const slide = usePanGesture({
    enabled,
    onActivate: begin,
    onUpdate: follow,
    activeOffsetX: [-6, 6],
    failOffsetY: [-12, 12],
  })
  const tap = useTapGesture({ enabled, onActivate: begin })
  const touch = useCompetingGestures(slide, tap)
  const nudge = (by: number) => change(Math.max(step, reserve, value + by * step))
  return (
    <GestureDetector gesture={touch}>
      <View
        collapsable={false}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Spending limit"
        accessibilityValue={{ text: fmt(value) }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(event) => nudge(event.nativeEvent.actionName === 'increment' ? 1 : -1)}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        style={styles.scale}
      >
        <View style={styles.ticks}>
          {Array.from({ length: count + 1 }, (_, i) => (
            <View
              key={i}
              style={[
                styles.tick,
                i % 10 === 0 && styles.long,
                { backgroundColor: low + i * step <= value ? c.barOver : c.raisedMore },
              ]}
            />
          ))}
        </View>
        {[0, 1, 2, 3, 4].map((i) => (
          <Text key={i} kind="small" maxFontSizeMultiplier={1} style={[styles.mark, { left: `${i * 25}%` }]}>
            {short(low + i * 10 * step)}
          </Text>
        ))}
        <Animated.View style={[styles.pin, { backgroundColor: c.ink }, pin]}>
          <View style={[styles.knob, { borderColor: c.ink, backgroundColor: c.card }]}>
            <View style={[styles.eye, { backgroundColor: c.ink }]} />
          </View>
        </Animated.View>
      </View>
    </GestureDetector>
  )
}

export function LimitCard() {
  const { db, data, month, today, time, fmt, open, save, prefs } = useApp()
  const { narrow } = useLayout()
  const [draft, setDraft] = useState<number | null>(null)
  const plan = effective(db.plans, month)
  const budget = data.budget
  const edit = () => open('budget')

  if (budget == null || prefs.hidden)
    return (
      <Standout
        strip={
          <Strip
            label="Change your plan"
            buttons={[
              { title: budget == null ? 'Set a limit' : 'Change limit', onPress: edit },
              { title: 'Salary', onPress: () => open('salary') },
            ]}
          />
        }
      >
        <Text kind="sub">Spending limit</Text>
        <Text kind="figure">{budget == null ? 'Not set' : fmt(budget)}</Text>
        <Text kind="sub">
          {budget == null ? 'Set one to see what you can spend each day.' : 'Show amounts to change it here.'}
        </Text>
      </Standout>
    )

  const step = stepFor(budget)
  const value = draft ?? budget
  const reserve = plan.fixed || 0
  const next = { ...db, plans: upsert(db.plans, { ...plan, since: month, budget: value, fixed: reserve }) }
  const share = month === datePart(today) ? allowance(next, today, dayIsOver(db, today, time)) : null
  const perDay = share ? share.byLimit : Math.max(0, Math.floor((value - reserve) / days(month) / 100) * 100)
  const over = !!share && share.free < 0
  const move = (by: number) => setDraft(Math.max(step, reserve, Math.round((value + by) / step) * step))
  const changed = value !== budget
  return (
    <Standout
      strip={
        <Strip
          label="Change your plan"
          buttons={[
            { key: 'less', title: '−' + fmt(step), onPress: () => move(-step) },
            { key: 'more', title: '+' + fmt(step), onPress: () => move(step) },
            { title: 'Salary', onPress: () => open('salary') },
            {
              title: 'Save',
              on: changed,
              disabled: !changed,
              onPress: () =>
                save(next, `Your limit is now ${fmt(value)}.`, planCommand({ plan: next.plans.at(-1) })) &&
                setDraft(null),
            },
          ]}
        />
      }
    >
      <Between style={styles.head}>
        <Press label={'Spending limit, ' + fmt(value) + ', type an amount'} onPress={edit}>
          <Text kind="sub">Spending limit</Text>
          <Text kind="figure" style={narrow && display(33, -0.045)}>
            {fmt(value)}
          </Text>
        </Press>
        <View style={styles.gives}>
          <Text kind="sub">{over ? 'You are over by' : 'That gives you'}</Text>
          <Text accessibilityLiveRegion="polite" style={display(narrow ? 19 : 22, -0.03, 1.5)}>
            {over ? fmt(-share.free) : fmt(perDay) + ' a day'}
          </Text>
        </View>
      </Between>
      <Scale {...{ value, step, reserve }} base={Math.round(budget / step) * step} change={setDraft} />
      {share?.isShort && !over && (
        <Text kind="sub">{`Your money only allows ${fmt(share.daily)} ${untilText(share)}.`}</Text>
      )}
    </Standout>
  )
}

const styles = StyleSheet.create({
  // Very large amounts take a line each.
  head: { alignItems: 'flex-start', flexWrap: 'wrap', rowGap: 6 },
  gives: { alignItems: 'flex-end', marginLeft: 'auto' },
  scale: { height: 108, marginTop: 6, marginHorizontal: 10, marginBottom: 6 },
  ticks: {
    position: 'absolute',
    left: -1,
    right: -1,
    bottom: 28,
    height: 26,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  tick: { width: 2, height: 15, borderRadius: 1 },
  long: { height: 26 },
  mark: { position: 'absolute', bottom: 2, width: 56, marginLeft: -28, textAlign: 'center' },
  pin: { position: 'absolute', left: -3, bottom: 26, width: 6, height: 40, borderRadius: 3 },
  knob: {
    position: 'absolute',
    top: -20,
    left: -11,
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eye: { width: 10, height: 10, borderRadius: 5 },
})
