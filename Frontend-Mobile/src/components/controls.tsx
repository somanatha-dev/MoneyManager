import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedStyle, useDerivedValue, withSpring, withTiming } from 'react-native-reanimated'
import { ease, spring } from '@/theme/motion'
import { createStyles, useColors } from '@/theme/ThemeProvider'
import { fonts } from '@/theme/type'
import { IconButton } from './buttons'
import { Icon } from './Icon'
import { Press } from './Press'
import { Text } from './Text'

type SegmentsProps<T extends string> = {
  values: readonly T[]
  value: T
  select: (value: T) => void
  label: string
}

/** One choice out of a few. The marker slides to the chosen one. */
export function Segments<T extends string>({ values, value, select, label }: SegmentsProps<T>) {
  const styles = useStyles()
  const c = useColors()
  const [width, setWidth] = useState(0)
  const index = values.indexOf(value)
  const step = (width - 8) / values.length
  const at = useDerivedValue(() => withSpring(Math.max(0, index) * step, spring), [index, step])
  const marker = useAnimatedStyle(() => ({ transform: [{ translateX: at.get() }] }))
  return (
    <View
      style={styles.segments}
      accessibilityRole="tablist"
      accessibilityLabel={label}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
    >
      {width > 0 && index >= 0 && <Animated.View style={[styles.marker, { width: step }, marker]} />}
      {values.map((item) => {
        const on = item === value
        return (
          <Press
            key={item}
            label={item}
            selected={on}
            accessibilityRole="tab"
            haptic="select"
            shrink={0.97}
            onPress={() => select(item)}
            // Until it has been measured, the chosen part is coloured where it stands.
            style={[styles.segment, on && !width && styles.chosen]}
          >
            <Text
              kind="label"
              tight
              numberOfLines={1}
              adjustsFontSizeToFit
              style={{ color: on ? c.onSelect : c.muted, fontFamily: on ? fonts.strong : fonts.medium }}
            >
              {item}
            </Text>
          </Press>
        )
      })}
    </View>
  )
}

export function Switch({ on, label, change }: { on: boolean; label: string; change: () => void }) {
  const c = useColors()
  const at = useDerivedValue(() => withSpring(on ? 1 : 0, spring), [on])
  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: at.get() * 22 }] }))
  return (
    <Press
      label={label}
      accessibilityRole="switch"
      accessibilityState={{ checked: on }}
      haptic="select"
      shrink={0.97}
      hitSlop={6}
      onPress={change}
      style={[shapes.track, { backgroundColor: on ? c.accent : c.raisedMore }]}
    >
      <Animated.View style={[shapes.thumb, { backgroundColor: on ? c.onAccent : c.muted }, thumb]} />
    </Press>
  )
}

/** Minus, value, plus. */
export function Stepper(props: {
  children: string
  less: () => void
  more: () => void
  lessLabel: string
  moreLabel: string
  atStart?: boolean
  atEnd?: boolean
  /** Opens a picker for values that are far away. */
  onPress?: () => void
}) {
  const styles = useStyles()
  const { card } = useColors()
  return (
    <View style={styles.stepper}>
      <IconButton
        icon="minus"
        label={props.lessLabel}
        background={card}
        onPress={props.less}
        disabled={props.atStart}
      />
      <Press label={props.children} disabled={!props.onPress} onPress={props.onPress} style={shapes.step}>
        <Text kind="button" accessibilityLiveRegion="polite">
          {props.children}
        </Text>
      </Press>
      <IconButton icon="plus" label={props.moreLabel} background={card} onPress={props.more} disabled={props.atEnd} />
    </View>
  )
}

export function Checkbox({
  on,
  change,
  children,
  disabled,
}: {
  on: boolean
  change: (on: boolean) => void
  children: string
  disabled?: boolean
}) {
  const c = useColors()
  const shown = useDerivedValue(() => withTiming(on ? 1 : 0, { duration: 160, easing: ease }), [on])
  const mark = useAnimatedStyle(() => ({ opacity: shown.get(), transform: [{ scale: 0.6 + shown.get() * 0.4 }] }))
  return (
    <Press
      label={children}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on, disabled: !!disabled }}
      haptic="select"
      shrink={1}
      disabled={disabled}
      onPress={() => change(!on)}
      style={[shapes.check, disabled && { opacity: 0.55 }]}
    >
      <View style={[shapes.box, { borderColor: on ? c.accent : c.muted, backgroundColor: on ? c.accent : undefined }]}>
        <Animated.View style={mark}>
          <Icon name="check" size={16} weight={3} color={c.onAccent} />
        </Animated.View>
      </View>
      <Text style={shapes.fill}>{children}</Text>
    </Press>
  )
}

const shapes = StyleSheet.create({
  track: { width: 54, height: 32, borderRadius: 16, padding: 4 },
  thumb: { width: 24, height: 24, borderRadius: 12 },
  check: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  box: { width: 24, height: 24, borderRadius: 8, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  fill: { flex: 1 },
  step: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
})
const useStyles = createStyles((c) => ({
  segments: { flexDirection: 'row', padding: 4, borderRadius: 26, backgroundColor: c.raised },
  marker: { position: 'absolute', top: 4, bottom: 4, left: 4, borderRadius: 22, backgroundColor: c.select },
  chosen: { borderRadius: 22, backgroundColor: c.select },
  segment: { flex: 1, minHeight: 44, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 56,
    paddingHorizontal: 6,
    borderRadius: 28,
    backgroundColor: c.raised,
  },
}))
