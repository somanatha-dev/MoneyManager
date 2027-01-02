import { useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated'
import Svg, { Line } from 'react-native-svg'
import { ease } from '@/theme/motion'
import { useColors } from '@/theme/ThemeProvider'
import { fonts } from '@/theme/type'
import { Press } from '../Press'
import { Text } from '../Text'
import { Axis } from './Axis'

/** `none` says why there is no number. */
type Point = { key: string; name: string; amount: number | null; future?: boolean; none?: string }
const highestOf = (points: { amount?: number | null }[]) =>
  points.reduce((best, point, i) => ((point.amount || 0) > (points[best].amount || 0) ? i : best), 0)

type BarsProps = {
  points: Point[]
  plan?: number
  axis: [index: number, text: string][]
  picked?: number | null
  pick?: (index: number | null) => void
  fmt: (paise: number) => string
  hidden?: boolean
  /** Writes the amount over the tallest bar. */
  showTop?: boolean
  name: string
  height?: number
  /** Share of each slot left empty on either side. */
  gap?: number
}

const edgeOf = (i: number, count: number) => (i === 0 ? 'start' : i === count - 1 ? 'end' : undefined)

function Rise({
  grown,
  share,
  height,
  bottom,
  color,
  round,
}: {
  grown: SharedValue<number>
  share: number
  height: number
  bottom: number
  color: string
  round: boolean
}) {
  // Bars start one after the other, and all end together. They are stretched, which needs no new layout.
  const shape = useAnimatedStyle(() => ({
    transform: [{ scaleY: Math.max(0.001, Math.min(1, grown.get() * 1.5 - share * 0.5)) }],
  }))
  return (
    <Animated.View style={[styles.bar, { bottom, height, backgroundColor: color }, round && styles.round, shape]} />
  )
}

/** Bars with the part above plan in a stronger colour. Each bar is a button that picks its period. */
export function DayBars({
  points,
  plan = 0,
  axis,
  picked,
  pick,
  fmt,
  hidden,
  showTop,
  name,
  height = 190,
  gap = 15,
}: BarsProps) {
  const c = useColors()
  const grown = useSharedValue(0)
  const span = points[0]?.key + points.length
  useEffect(() => {
    grown.set(0)
    grown.set(withTiming(1, { duration: 560, easing: ease }))
  }, [span, grown])
  const highest = Math.max(plan * 1.35, ...points.map((point) => point.amount || 0), 1)
  const unit = (height * 0.88) / highest
  const top = highestOf(points)
  const planTop = plan * unit
  const many = points.length > 10
  const labelled = !!showTop && !hidden && picked == null && !!points[top]?.amount
  const nearEnd = many && top > points.length - 4
  return (
    <View accessibilityLabel={name}>
      <View style={[styles.bars, { height, borderColor: c.line }]}>
        {points.map((point, i) => {
          const amount = point.amount || 0
          const over = !hidden && plan > 0 && amount > plan
          const share = i / points.length
          const shared = { grown, share }
          return (
            <Press
              key={point.key}
              shrink={1}
              haptic="select"
              disabled={point.future || !!point.none || !pick}
              selected={picked === i}
              label={point.name + ', ' + (point.none ?? (point.future ? 'still to come' : fmt(amount)))}
              onPress={() => pick?.(picked === i ? null : i)}
              style={styles.slot}
            >
              <View style={[styles.fill, picked != null && picked !== i && styles.dim]}>
                {point.future || point.none ? null : amount ? (
                  <View style={[styles.space, { left: `${gap}%`, right: `${gap}%` }]}>
                    <Rise
                      {...shared}
                      height={hidden ? height * 0.3 : Math.max(3, (over ? plan : amount) * unit)}
                      bottom={0}
                      color={c.bar}
                      round={!over}
                    />
                    {over && (
                      <Rise
                        {...shared}
                        height={(amount - plan) * unit - 2}
                        bottom={planTop + 2}
                        color={c.barOver}
                        round
                      />
                    )}
                  </View>
                ) : (
                  <View style={[styles.none, { backgroundColor: c.muted }]} />
                )}
              </View>
            </Press>
          )
        })}
        {labelled && (
          <Text
            pointerEvents="none"
            numberOfLines={1}
            style={[
              styles.top,
              { bottom: points[top].amount! * unit + 4 },
              nearEnd ? styles.topEnd : { left: `${((top + 0.5) / points.length) * 100}%`, marginLeft: -40 },
            ]}
          >
            {fmt(points[top].amount!)}
          </Text>
        )}
        {plan > 0 && !hidden && (
          <Svg pointerEvents="none" width="100%" height={2} style={[styles.plan, { bottom: planTop }]}>
            <Line
              x1={0}
              y1={1}
              x2="100%"
              y2={1}
              stroke={c.ink}
              strokeOpacity={0.75}
              strokeWidth={2}
              strokeDasharray="2 5"
            />
          </Svg>
        )}
      </View>
      <Axis
        marks={axis.map(([i, text]) => ({
          key: i,
          text,
          at: ((i + 0.5) / points.length) * 100,
          edge: many ? edgeOf(i, points.length) : undefined,
        }))}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  bars: { flexDirection: 'row', borderBottomWidth: 1 },
  slot: { flex: 1, height: '100%' },
  space: { position: 'absolute', top: 0, bottom: 0 },
  fill: { flex: 1 },
  dim: { opacity: 0.42 },
  bar: { position: 'absolute', left: 0, right: 0, transformOrigin: 'bottom' },
  round: { borderTopLeftRadius: 5, borderTopRightRadius: 5 },
  none: { position: 'absolute', bottom: 4, left: '50%', width: 4, height: 4, marginLeft: -2, borderRadius: 2 },
  top: {
    position: 'absolute',
    width: 80,
    textAlign: 'center',
    fontFamily: fonts.display,
    fontSize: 14,
    lineHeight: 18,
  },
  topEnd: { right: 0, textAlign: 'right' },
  plan: { position: 'absolute', left: 0 },
})
