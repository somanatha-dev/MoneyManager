import { useEffect, type ReactNode } from 'react'
import type { StyleProp, ViewStyle } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated'
import { feel } from '@/lib/haptics'

/** Shakes once each time `when` becomes a new problem, to point at what is missing. */
export function Shake({ when, children, style }: { when: unknown; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const at = useSharedValue(0)
  useEffect(() => {
    if (!when) return
    feel.problem()
    const step = (to: number) => withTiming(to, { duration: 60 })
    at.set(withSequence(step(-7), step(6), step(-4), step(3), step(0)))
  }, [when, at])
  const shape = useAnimatedStyle(() => ({ transform: [{ translateX: at.get() }] }))
  return <Animated.View style={[style, shape]}>{children}</Animated.View>
}
