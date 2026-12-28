import { Easing, FadeIn, FadeInDown, ZoomIn } from 'react-native-reanimated'

// The same curves as the website. Reanimated turns all of these off when the phone asks for less motion.
export const ease = Easing.bezier(0.2, 0.9, 0.25, 1)
export const spring = { duration: 340, dampingRatio: 0.8 }

/** Cards rise into place, one after the other. Short, so nobody waits for them. */
export const rise = (index = 0) =>
  FadeInDown.duration(260)
    .delay(Math.min(index, 4) * 25)
    .easing(ease)
export const pop = ZoomIn.duration(260).easing(Easing.bezier(0.3, 1.5, 0.5, 1))
export const appear = FadeIn.duration(160)
