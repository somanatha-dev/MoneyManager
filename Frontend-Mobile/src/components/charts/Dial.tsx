import { useEffect, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { GestureDetector, useCompetingGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler'
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import Svg, { Circle, G, Path } from 'react-native-svg'
import { scheduleOnRN } from 'react-native-worklets'
import { label } from '@/domain/model.js'
import { feel } from '@/lib/haptics'
import { mix } from '@/theme/colour'
import { ease } from '@/theme/motion'
import { useTheme } from '@/theme/ThemeProvider'
import { display, fonts } from '@/theme/type'
import { glyphs } from '../glyphs.js'
import { Text } from '../Text'

// One spoke per day around a 290 degree arc, in a 390 by 324 drawing.
const cx = 195
const cy = 172
const inner = 100
const planLength = 20.5
const longest = 62
export const dialRatio = 390 / 324
const angleOf = (index: number, count: number) => -145 + (index * 290) / (count - 1)

function at(angle: number, radius: number) {
  const a = (angle * Math.PI) / 180
  return [cx + radius * Math.sin(a), cy - radius * Math.cos(a)].map((n) => +n.toFixed(2))
}
function ring(radius: number) {
  const [x0, y0] = at(-149, radius)
  const [x1, y1] = at(149, radius)
  return `M${x0} ${y0}A${radius} ${radius} 0 1 1 ${x1} ${y1}`
}
// Days run from the first spending colour to the last as the month goes on.
function tone([a, b, c]: string[], index: number, last: number) {
  const t = last ? index / last : 1
  return t < 0.5 ? mix(a, b, t * 2) : mix(b, c, t * 2 - 1)
}

type Reach = { index: number; from?: number; length: number }

/** Several spokes in one stroke, so a month is a handful of shapes to draw and not one for every day. */
const spokes = (list: Reach[], count: number) =>
  list
    .map(({ index, from = inner, length }) => {
      const angle = angleOf(index, count)
      return `M${at(angle, from).join(' ')}L${at(angle, from + Math.max(0.1, length)).join(' ')}`
    })
    .join('')

function Spokes({ d, color, opacity }: { d: string; color: string; opacity?: number }) {
  if (!d) return null
  return <Path d={d} fill="none" stroke={color} strokeOpacity={opacity} strokeWidth={9} strokeLinecap="round" />
}

type DialProps = {
  month: string
  width: number
  spent: number[]
  count: number
  plan: number
  room?: number
  marks?: { day: number; icon: string }[]
  picked?: number | null
  pick?: ((index: number | null) => void) | null
  hidden?: boolean
  name: string
  children?: ReactNode
}

export function Dial({
  month,
  width,
  spent,
  count,
  plan,
  room = 0,
  marks = [],
  picked,
  pick,
  hidden,
  name,
  children,
}: DialProps) {
  const { hero } = useTheme()
  const scale = width / 390
  const today = spent.length - 1
  const focus = picked ?? today
  const unit = planLength / (plan || Math.max(1, ...spent) / 2)
  const lengthOf = (amount: number) => (hidden ? 12 : Math.min(longest, amount * unit))
  const roomLength = hidden ? 12 : Math.max(3, Math.min(longest, room * unit))
  const under = useSharedValue(-1)
  // The whole month turns into place as one picture, which costs a phone next to nothing.
  const shown = useSharedValue(0)
  useEffect(() => shown.set(withTiming(1, { duration: 520, easing: ease })), [shown])
  const turning = useAnimatedStyle(() => ({
    opacity: Math.min(1, shown.get() * 1.6),
    transform: [{ rotate: (shown.get() - 1) * 26 + 'deg' }, { scale: 0.9 + shown.get() * 0.1 }],
  }))

  const all = Array.from({ length: count }, (_, index) => ({ index, length: 0 }))
  const isSpent = (index: number) => index <= today && !!spent[index]
  const quiet = all.filter(({ index }) => !isSpent(index) && (index <= today || !room))
  const ahead = room ? all.slice(today + 1).map(({ index }) => ({ index, length: roomLength })) : []
  const ends = ahead.map(({ index }) => ({ index, from: inner + roomLength, length: 0 }))
  const spending = all
    .filter(({ index }) => isSpent(index))
    .map(({ index }) => ({ index, length: lengthOf(spent[index]) }))
  const past = spending
    .filter(({ length }) => plan > 0 && !hidden && length > planLength + 1)
    .map(({ index, length }) => ({ index, from: inner + planLength + 1, length: length - planLength - 1 }))

  function choose(index: number) {
    feel.select()
    pick?.(index === today ? null : index)
  }
  function follow(x: number, y: number) {
    'worklet'
    const angle = (Math.atan2(x / scale - cx, cy - y / scale) * 180) / Math.PI
    const index = Math.min(today, Math.round(((Math.max(-145, Math.min(145, angle)) + 145) * (count - 1)) / 290))
    if (index === under.get()) return
    under.set(index)
    scheduleOnRN(choose, index)
  }
  const near = (x: number, y: number) => {
    'worklet'
    const r = Math.hypot(x / scale - cx, y / scale - cy)
    return r > 78 && r < 190
  }
  const enabled = !!pick && today >= 0
  type Touch = { x: number; y: number }
  const begin = ({ x, y }: Touch) => {
    'worklet'
    under.set(-1)
    if (near(x, y)) follow(x, y)
  }
  const move = ({ x, y }: Touch) => {
    'worklet'
    follow(x, y)
  }
  // A sideways drag or a short hold moves along the days. Anything else still scrolls the page.
  const slide = usePanGesture({
    enabled,
    onActivate: begin,
    onUpdate: move,
    activeOffsetX: [-9, 9],
    failOffsetY: [-9, 9],
  })
  const hold = usePanGesture({ enabled, onActivate: begin, onUpdate: move, activateAfterLongPress: 160 })
  const tap = useTapGesture({ enabled, onActivate: begin })
  const touch = useCompetingGestures(slide, hold, tap)

  const dayText = label(month + '-' + String(focus + 1).padStart(2, '0'), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
  const [dayX, dayY] = at(angleOf(focus, count), inner + lengthOf(spent[focus] || 0) + 21)
  const step = (by: number) => {
    const next = focus + by
    if (next >= 0 && next <= today) choose(next)
  }
  return (
    <GestureDetector gesture={touch}>
      <View
        collapsable={false}
        accessible
        accessibilityRole={pick ? 'adjustable' : 'image'}
        accessibilityLabel={name}
        accessibilityValue={pick && today >= 0 ? { text: dayText } : undefined}
        accessibilityActions={pick ? [{ name: 'increment' }, { name: 'decrement' }] : undefined}
        onAccessibilityAction={(event) => step(event.nativeEvent.actionName === 'increment' ? 1 : -1)}
        style={{ width, height: width / dialRatio, alignSelf: 'center' }}
      >
        <Animated.View style={[styles.turning, { transformOrigin: [cx * scale, cy * scale, 0] }, turning]}>
          <Svg width={width} height={width / dialRatio} viewBox="0 0 390 324">
            {plan > 0 && (
              <Path
                d={ring(inner + planLength)}
                fill="none"
                stroke={hero.line}
                strokeWidth={1.5}
                strokeDasharray="1 5"
                strokeLinecap="round"
              />
            )}
            <Spokes d={spokes(quiet, count)} color={hero.track} />
            <Spokes d={spokes(ahead, count)} color={hero.room} opacity={0.26} />
            <Spokes d={spokes(ends, count)} color={hero.room} />
            {spending.map(({ index, length }) => {
              const color = tone(hero.spend, index, today)
              const d = spokes([{ index, length }], count)
              return (
                <G key={index}>
                  {index === focus && (
                    <Path d={d} stroke={color} strokeWidth={19} strokeLinecap="round" strokeOpacity={0.28} />
                  )}
                  <Spokes d={d} color={color} opacity={picked != null && picked !== index ? 0.38 : 1} />
                </G>
              )
            })}
            <Spokes d={spokes(past, count)} color={hero.over} opacity={picked == null ? 1 : 0.38} />
            {picked != null && (
              <Spokes
                d={spokes(
                  past.filter(({ index }) => index === picked),
                  count
                )}
                color={hero.over}
              />
            )}
            {marks.map(({ day, icon }) => {
              const [x, y] = at(angleOf(day - 1, count), inner + roomLength + 21)
              return (
                <G key={day}>
                  <Circle cx={x} cy={y} r={11} fill={hero.ink} />
                  <G x={x - 7} y={y - 7} scale={0.5833}>
                    <Path
                      d={glyphs[icon] || glyphs.tag}
                      fill="none"
                      stroke={hero.solid}
                      strokeWidth={2.6}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </G>
                </G>
              )
            })}
          </Svg>
        </Animated.View>
        {today >= 0 && (
          <Text
            maxFontSizeMultiplier={1}
            style={[styles.day, { left: dayX * scale - 16, top: dayY * scale - 9, color: hero.ink }]}
          >
            {focus + 1}
          </Text>
        )}
        {children}
      </View>
    </GestureDetector>
  )
}

/** The figure in the middle. It keeps its place as the dial grows. */
export function DialCentre({
  width,
  above,
  figure,
  below,
}: {
  width: number
  above?: string
  figure: string
  below?: string
}) {
  const { hero } = useTheme()
  // ₹1,34,045 and even ₹1,01,34,045 have to fit between the strokes.
  const size = width * ([0.145, 0.124, 0.104, 0.104, 0.09][figure.length - 6] ?? (figure.length > 10 ? 0.08 : 0.16))
  const small = { fontSize: Math.max(13.5, width * 0.039), lineHeight: Math.max(18, width * 0.051), color: hero.muted }
  return (
    <View pointerEvents="none" style={[styles.centre, { height: width * 0.27, top: width * 0.29 }]}>
      {above && (
        <Text maxFontSizeMultiplier={1} style={small}>
          {above}
        </Text>
      )}
      <Text
        numberOfLines={figure.includes('\n') ? 2 : 1}
        adjustsFontSizeToFit
        maxFontSizeMultiplier={1}
        style={[display(size, -0.05, 1.18), styles.figure, { color: hero.ink }]}
      >
        {figure}
      </Text>
      {below && (
        <Text maxFontSizeMultiplier={1} style={[small, styles.figure]}>
          {below}
        </Text>
      )}
    </View>
  )
}

export function DialFoot({ width, title, text }: { width: number; title?: string; text: string }) {
  const { hero } = useTheme()
  const small = {
    fontSize: Math.max(13.5, width * 0.036),
    lineHeight: Math.max(17, width * 0.045),
    textAlign: 'center',
  } as const
  return (
    <View pointerEvents="none" style={[styles.foot, { top: (width / dialRatio) * 0.85 }]}>
      {title && (
        <Text tight style={[small, { color: hero.ink, fontFamily: fonts.strong }]}>
          {title}
        </Text>
      )}
      <Text tight style={[small, { color: hero.muted }]}>
        {text}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  turning: { position: 'absolute', top: 0, left: 0 },
  day: {
    position: 'absolute',
    width: 32,
    textAlign: 'center',
    fontFamily: fonts.display,
    fontSize: 13,
    lineHeight: 18,
  },
  centre: { position: 'absolute', left: '19%', right: '19%', alignItems: 'center', justifyContent: 'center' },
  figure: { textAlign: 'center' },
  foot: { position: 'absolute', left: '28%', right: '28%' },
})
