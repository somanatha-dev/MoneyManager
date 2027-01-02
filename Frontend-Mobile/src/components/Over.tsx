import { createContext, use, useEffect, useState, type ReactNode } from 'react'
import type { StyleProp, ViewStyle } from 'react-native'
import Animated, { useAnimatedStyle, useDerivedValue, withTiming } from 'react-native-reanimated'
import { ease } from '@/theme/motion'

const LeavingContext = createContext(false)

/** A value, which stays as it was once this is only fading away. So a page does not change its words while it goes. */
export function useHeld<Value extends string | boolean>(value: Value) {
  const leaving = use(LeavingContext)
  const [held, setHeld] = useState(value)
  if (!leaving && held !== value) setHeld(value)
  return leaving ? held : value
}

type OverProps = { children: ReactNode; style: StyleProp<ViewStyle>; time?: number; drop?: number; loose?: boolean }

/**
 * Something that lies over the app. It is there at once, and fades when `children` are gone, sinking by `drop`. `loose`
 * lets fingers through beside it.
 *
 * It is an ordinary view that stays a moment longer, and not `exiting` of Reanimated. That one keeps a view on the phone
 * which React has already let go of. When whole pages changed below it at the same moment, the app stopped on Android.
 */
export function Over({ children, style, time = 200, drop = 0, loose }: OverProps) {
  const here = !!children
  const [kept, setKept] = useState(children)
  if (here && kept !== children) setKept(children)
  const shown = here ? children : kept
  useEffect(() => {
    if (here) return
    const timer = setTimeout(() => setKept(null), time)
    return () => clearTimeout(timer)
  }, [here, time])
  const there = useDerivedValue(() => (here ? 1 : withTiming(0, { duration: time, easing: ease })), [here, time])
  const fading = useAnimatedStyle(() => ({
    opacity: there.get(),
    transform: [{ translateY: (1 - there.get()) * drop }],
  }))
  if (!shown) return null
  return (
    <Animated.View
      style={[style, fading]}
      pointerEvents={!here ? 'none' : loose ? 'box-none' : 'auto'}
      aria-hidden={!here}
      importantForAccessibility={here ? 'auto' : 'no-hide-descendants'}
    >
      <LeavingContext value={!here}>{shown}</LeavingContext>
    </Animated.View>
  )
}
