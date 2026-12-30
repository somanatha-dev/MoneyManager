import { useEffect, useId, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import Svg, { Circle, Defs, Line, LinearGradient, Path, Pattern, Stop } from 'react-native-svg'
import { split } from '@/theme/colour'
import { ease } from '@/theme/motion'
import { useColors } from '@/theme/ThemeProvider'
import { Text } from '../Text'
import { Axis } from './Axis'

const height = 170

type PaceProps = {
  /** Running totals with the origin at index 0, one more item than days so far. */
  series: number[]
  limit: number | null
  count: number
  /** The day somebody started in this month, if that was not the first. */
  first?: number
  name: string
}

/** Running everyday spending against the same limit spread evenly over the month. */
export function PaceChart({ series, limit, count, first = 1, name }: PaceProps) {
  const c = useColors()
  const id = useId().replace(/[^a-z0-9]/gi, '')
  const [width, setWidth] = useState(0)
  const drawn = useSharedValue(0)
  useEffect(() => {
    if (width) drawn.set(withTiming(1, { duration: 700, easing: ease }))
  }, [width, drawn])
  // A window slides over a chart that stands still, so nothing is measured or drawn again on the way.
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: (drawn.get() - 1) * width }] }))
  const stay = useAnimatedStyle(() => ({ transform: [{ translateX: (1 - drawn.get()) * width }] }))

  const days = series.slice(1)
  const top = Math.max(limit || 0, ...series, 1) * 1.04
  const share = (day: number) => (day - 1) / (count - 1)
  const y = (amount: number) => height - (amount / top) * height
  const points = days.map((amount, i) => [share(i + 1) * width, y(amount)])
  if (points.length === 1) points.unshift([0, height])
  const line = 'M' + points.map((p) => p.map((n) => n.toFixed(1)).join(' ')).join('L')
  const [endX, endY] = points.at(-1) || [0, height]
  const pace = (day: number) => y(((limit || 0) * Math.max(0, day - first + 1)) / count)
  const even = limit ? pace(days.length) : null
  const area = `${line}L${endX.toFixed(1)} ${height}L${points[0]?.[0] || 0} ${height}Z`
  const fill = split(c.paceArea)
  const dots = split(c.paceDots)
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={name}>
      <View
        style={{ height, borderBottomWidth: 1, borderColor: c.line }}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      >
        {width > 0 && (
          <>
            <View style={[styles.reveal, { width, height }]}>
              <Animated.View style={[styles.reveal, { width, height }, slide]}>
                <Animated.View style={stay}>
                  <Svg width={width} height={height}>
                    <Defs>
                      <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
                        <Stop offset={0} stopColor={fill.color} stopOpacity={fill.opacity} />
                        <Stop offset={0.96} stopColor={fill.color} stopOpacity={0} />
                      </LinearGradient>
                      <Pattern id={id + 'd'} patternUnits="userSpaceOnUse" width={8} height={8}>
                        <Circle cx={4} cy={4} r={1.1} fill={dots.color} fillOpacity={dots.opacity} />
                      </Pattern>
                    </Defs>
                    <Path d={area} fill={`url(#${id})`} />
                    <Path d={area} fill={`url(#${id}d)`} />
                    <Path
                      d={line}
                      fill="none"
                      stroke={c.pace}
                      strokeWidth={9}
                      strokeOpacity={0.22}
                      strokeLinejoin="round"
                    />
                    <Path
                      d={line}
                      fill="none"
                      stroke={c.pace}
                      strokeWidth={3}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </Svg>
                </Animated.View>
              </Animated.View>
            </View>
            <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
              {limit ? (
                <Line
                  x1={share(first) * width}
                  y1={pace(first)}
                  x2={width}
                  y2={pace(count)}
                  stroke={c.muted}
                  strokeWidth={1.5}
                  strokeDasharray="1 6"
                  strokeLinecap="round"
                />
              ) : null}
            </Svg>
            <Animated.View
              entering={FadeIn.delay(420).duration(260)}
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            >
              {even != null && (
                <>
                  <View
                    style={[
                      styles.gap,
                      {
                        left: endX - 1,
                        top: Math.min(even, endY),
                        height: Math.abs(endY - even),
                        backgroundColor: c.ink,
                      },
                    ]}
                  />
                  <View style={[styles.even, { left: endX - 4, top: even - 4, backgroundColor: c.ink }]} />
                  {endX > width * 0.32 && (
                    <Text kind="small" style={[styles.label, { right: width - endX + 10, top: even - 14 }]}>
                      Even pace
                    </Text>
                  )}
                </>
              )}
              <View style={[styles.halo, { left: endX - 14, top: endY - 14, backgroundColor: c.paceArea }]} />
              <View
                style={[styles.dot, { left: endX - 9, top: endY - 9, borderColor: c.pace, backgroundColor: c.card }]}
              />
            </Animated.View>
          </>
        )}
      </View>
      <Axis
        marks={[1, 8, 15, 22, count].map((day) => ({
          key: day,
          text: String(day),
          at: share(day) * 100,
          edge: day === 1 ? 'start' : day === count ? 'end' : undefined,
        }))}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  reveal: { position: 'absolute', left: 0, top: 0, overflow: 'hidden' },
  gap: { position: 'absolute', width: 2 },
  even: { position: 'absolute', width: 8, height: 8, borderRadius: 4 },
  label: { position: 'absolute' },
  halo: { position: 'absolute', width: 28, height: 28, borderRadius: 14 },
  dot: { position: 'absolute', width: 18, height: 18, borderRadius: 9, borderWidth: 3.5 },
})
