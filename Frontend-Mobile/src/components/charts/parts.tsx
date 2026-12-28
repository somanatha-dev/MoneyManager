import { useEffect, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import Svg, { Line } from 'react-native-svg'
import { ease } from '@/theme/motion'
import { Text } from '../Text'

export type Share = { key: string; value: number; color: string }
// Hidden amounts become equal parts, so the bar gives nothing away.
const shares = (parts: Share[], hidden?: boolean) =>
  parts.filter((part) => hidden || part.value > 0).map((part) => ({ ...part, value: hidden ? 1 : part.value }))

/** Draws its content from left to right the first time it is shown. */
function Widen({ children, height }: { children: ReactNode; height?: number }) {
  const wide = useSharedValue(0)
  useEffect(() => wide.set(withTiming(1, { duration: 520, easing: ease })), [wide])
  const shape = useAnimatedStyle(() => ({ transform: [{ scaleX: wide.get() }] }))
  return (
    <Animated.View
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.widen, { height }, shape]}
    >
      {children}
    </Animated.View>
  )
}

/** A ruler of parts that add up to a whole. */
export function Ruler({ parts, hidden }: { parts: Share[]; hidden?: boolean }) {
  return (
    <Widen>
      <View style={styles.ruler}>
        {shares(parts, hidden).map(({ key, value, color }) => (
          <View key={key} style={[styles.part, { flexGrow: value }]}>
            <Svg width="100%" height={22}>
              <Line x1={0} y1={11} x2="100%" y2={11} stroke={color} strokeWidth={22} strokeDasharray="2 5" />
            </Svg>
            <View style={[styles.base, { backgroundColor: color }]} />
          </View>
        ))}
      </View>
    </Widen>
  )
}

/** One bar split into parts. */
export function SplitBar({ parts, hidden, thin }: { parts: Share[]; hidden?: boolean; thin?: boolean }) {
  const list = shares(parts, hidden)
  const outer = thin ? 7 : 16
  const inner = thin ? 3 : 5
  return (
    <Widen height={thin ? 14 : 56}>
      <View style={styles.split}>
        {list.map(({ key, value, color }, i) => {
          const left = i ? inner : outer
          const right = i === list.length - 1 ? outer : inner
          return (
            <View
              key={key}
              style={{
                flexGrow: value,
                flexShrink: 1,
                flexBasis: 0,
                minWidth: 8,
                backgroundColor: color,
                borderTopLeftRadius: left,
                borderBottomLeftRadius: left,
                borderTopRightRadius: right,
                borderBottomRightRadius: right,
              }}
            />
          )
        })}
      </View>
    </Widen>
  )
}

export function Swatch({ color }: { color: string }) {
  return <View style={[styles.swatch, { backgroundColor: color }]} />
}

export function Legend({ items }: { items: [name: string, color: string][] }) {
  return (
    <View style={styles.legend}>
      {items.map(([name, color]) => (
        <View key={name} style={styles.legendItem}>
          <Swatch color={color} />
          <Text kind="small">{name}</Text>
        </View>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  widen: { transformOrigin: 'left' },
  ruler: { flexDirection: 'row', gap: 4 },
  part: { flexShrink: 1, flexBasis: 0, minWidth: 12, gap: 4, overflow: 'hidden' },
  base: { height: 9, borderRadius: 5 },
  split: { flex: 1, flexDirection: 'row', gap: 3 },
  swatch: { width: 11, height: 11, borderRadius: 4 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, columnGap: 16 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 7 },
})
