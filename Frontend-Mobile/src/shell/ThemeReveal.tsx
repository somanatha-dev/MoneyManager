import { useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated'
import { useScreen } from '@/lib/useScreen'
import { palette } from '@/theme/palette'
import { onDrawn, onTurn, type Turn } from '@/theme/turn'

const spread = 430
const fade = 300
/** It never stays longer than this, whatever happens below it. */
const longest = 1600
const grow = Easing.bezier(0.4, 0, 0.2, 1)

/** The new colours spread from the button that was pressed. The app changes underneath, then shows again. */
function Spread({ turn, done }: { turn: Turn; done: () => void }) {
  const { width, height } = useScreen()
  const x = turn.from?.absoluteX ?? width / 2
  const y = turn.from?.absoluteY ?? height / 2
  // Far enough to reach the corner that is furthest away.
  const radius = Math.hypot(Math.max(x, width - x), Math.max(y, height - y)) + 24
  const { canvas, accent } = palette[turn.to].page
  const open = useSharedValue(0)
  const cover = useSharedValue(1)
  const disc = useAnimatedStyle(() => ({ transform: [{ scale: open.get() }] }))
  const edge = useAnimatedStyle(() => ({
    opacity: 0.55 * (1 - open.get()),
    transform: [{ scale: Math.min(1, open.get() * 1.16 + 0.02) }],
  }))
  const whole = useAnimatedStyle(() => ({ opacity: cover.get() }))
  useEffect(() => {
    open.set(withTiming(1, { duration: spread, easing: grow }))
    let leaving = false
    const timers: ReturnType<typeof setTimeout>[] = []
    // The screens are redrawn while they are covered, and the cover leaves once that is done.
    const leave = () => {
      if (leaving) return
      leaving = true
      cover.set(withDelay(30, withTiming(0, { duration: fade })))
      timers.push(setTimeout(done, fade + 60))
    }
    const stop = onDrawn(leave)
    timers.push(
      setTimeout(() => turn.change(), spread + 20),
      setTimeout(leave, longest)
    )
    return () => {
      stop()
      timers.forEach(clearTimeout)
    }
  }, [turn, done, open, cover])
  const circle = {
    position: 'absolute',
    left: x - radius,
    top: y - radius,
    width: radius * 2,
    height: radius * 2,
    borderRadius: radius,
  } as const
  return (
    // It takes every touch for that half second, so nothing is pressed by accident.
    <Animated.View style={[StyleSheet.absoluteFill, styles.clip, whole]}>
      <Animated.View style={[circle, { backgroundColor: accent }, edge]} />
      <Animated.View style={[circle, { backgroundColor: canvas }, disc]} />
    </Animated.View>
  )
}

/** Sits over the whole app and plays the change between light and dark. */
export function ThemeReveal() {
  const still = useReducedMotion()
  const [turn, setTurn] = useState<Turn | null>(null)
  useEffect(() => onTurn((next) => (still ? next.change() : setTurn((now) => now ?? next))), [still])
  const [done] = useState(() => () => setTurn(null))
  if (!turn) return null
  return (
    <View style={StyleSheet.absoluteFill}>
      <Spread turn={turn} done={done} />
    </View>
  )
}

const styles = StyleSheet.create({ clip: { overflow: 'hidden' } })
