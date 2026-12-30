import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedStyle, useDerivedValue, withSpring } from 'react-native-reanimated'
import { Icon } from '@/components/Icon'
import { Press } from '@/components/Press'
import { Text } from '@/components/Text'
import { pinLength } from '@/state/lock'
import { spring } from '@/theme/motion'
import { useColors } from '@/theme/ThemeProvider'
import { display } from '@/theme/type'
import { useLayout } from '@/theme/useLayout'

const rows = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
]

function Dot({ full }: { full: boolean }) {
  const { ink, muted } = useColors()
  const size = useDerivedValue(() => withSpring(full ? 1 : 0, spring), [full])
  const shape = useAnimatedStyle(() => ({ transform: [{ scale: size.get() }] }))
  return (
    <View style={[styles.dot, { borderColor: full ? ink : muted }]}>
      <Animated.View style={[styles.fill, { backgroundColor: ink }, shape]} />
    </View>
  )
}

/** How many digits are typed, without which ones. */
export function Dots({ count }: { count: number }) {
  return (
    <View
      style={styles.dots}
      accessible
      accessibilityLiveRegion="polite"
      accessibilityLabel={`${count} of ${pinLength} digits`}
    >
      {Array.from({ length: pinLength }, (_, i) => (
        <Dot key={i} full={i < count} />
      ))}
    </View>
  )
}

/** Words and dots above the keys. On a sheet of a phone on its side there is only room for them beside the keys. */
export function AbovePad({ top, below, children }: { top: ReactNode; below?: ReactNode; children: ReactNode }) {
  const { height } = useLayout()
  if (height >= 520)
    return (
      <View style={styles.stack}>
        {top}
        {children}
        {below}
      </View>
    )
  return (
    <View style={styles.beside}>
      <View style={[styles.stack, styles.words]}>
        {top}
        {below}
      </View>
      {children}
    </View>
  )
}

type PadProps = {
  digits: string
  change: (digits: string) => void
  disabled?: boolean
  /** A key for the finger, where a phone that opens with it has one too. */
  onFinger?: () => void
  /** Height that everything around the keys needs. */
  around: number
}

/** Large round keys. They keep their size on a large phone, and get smaller where there is no room. */
export function Pad({ digits, change, disabled, onFinger, around }: PadProps) {
  const { raised } = useColors()
  const { height, width, insets } = useLayout()
  const room = (height - insets.top - insets.bottom - around) / 4 - gap
  const size = Math.max(44, Math.min(76, room, (width - 96) / 3.6))
  const key = { width: size * 1.2, height: size, borderRadius: size / 2 }
  const type = (digit: string) => digits.length < pinLength && change(digits + digit)
  const number = (digit: string) => (
    <Press
      key={digit}
      label={digit}
      haptic="tap"
      shrink={0.92}
      disabled={disabled}
      onPress={() => type(digit)}
      style={[styles.key, key, { backgroundColor: raised }, disabled && styles.off]}
    >
      <Text tight style={display(size > 56 ? 29 : 24, -0.02)}>
        {digit}
      </Text>
    </Press>
  )
  return (
    <View style={styles.pad}>
      {rows.map((row) => (
        <View key={row[0]} style={styles.row}>
          {row.map(number)}
        </View>
      ))}
      <View style={styles.row}>
        {onFinger ? (
          <Press label="Use your finger" haptic="tap" shrink={0.92} onPress={onFinger} style={[styles.key, key]}>
            <Icon name="finger" size={30} />
          </Press>
        ) : (
          <View style={key} />
        )}
        {number('0')}
        <Press
          label="Delete"
          accessibilityHint="Hold to clear everything"
          haptic="tap"
          shrink={0.92}
          disabled={disabled || !digits}
          onPress={() => change(digits.slice(0, -1))}
          onLongPress={() => change('')}
          style={[styles.key, key, !digits && styles.off]}
        >
          <Icon name="back" size={26} />
        </Press>
      </View>
    </View>
  )
}

const gap = 12
const styles = StyleSheet.create({
  stack: { gap: 14 },
  beside: { flexDirection: 'row', alignItems: 'center', gap: 28 },
  words: { flex: 1 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 16, paddingVertical: 8 },
  dot: { width: 16, height: 16, borderWidth: 1.6, borderRadius: 8, padding: 1.5 },
  fill: { flex: 1, borderRadius: 6 },
  pad: { gap, alignSelf: 'center' },
  row: { flexDirection: 'row', justifyContent: 'center', gap: 14 },
  key: { alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.45 },
})
