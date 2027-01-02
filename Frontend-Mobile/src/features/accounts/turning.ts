import { useEffect } from 'react'
import { Easing, makeMutable, useAnimatedStyle, withTiming } from 'react-native-reanimated'

/** One dial for the rays of every circle. So a circle that goes to the middle carries on exactly where it was. */
const angle = makeMutable(0)
let watched = 0

function watch() {
  watched += 1
  if (watched === 1) {
    angle.set(0)
    angle.set(withTiming(150, { duration: 9000, easing: Easing.out(Easing.cubic) }))
  }
  return () => {
    watched -= 1
  }
}

/** Turns the rays around the circles, slower and slower until they rest. Then the phone has nothing left to draw. */
export function useTurning() {
  useEffect(watch, [])
  return angle
}
/** For those that only turn. */
export function useTurned() {
  const turned = useTurning()
  return useAnimatedStyle(() => ({ transform: [{ rotate: turned.get() + 'deg' }] }))
}
