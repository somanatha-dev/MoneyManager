import { cubicBezier, Easing } from 'react-native-reanimated'

// The same curves as the website. All of this is off when the phone asks for less motion.
export const ease = Easing.bezier(0.2, 0.9, 0.25, 1)
export const spring = { duration: 340, dampingRatio: 0.8 }

const settle = cubicBezier(0.2, 0.9, 0.25, 1)
const moving = { animationFillMode: 'backwards', animationTimingFunction: settle } as const

/** How things come into place, see Enter. Short, so nobody waits for them. */
export const enter = {
  /** Cards, one after the other. */
  rise: (index: number) => ({
    ...moving,
    animationName: {
      from: { opacity: 0, transform: [{ translateY: 25 }] },
      to: { opacity: 1, transform: [{ translateY: 0 }] },
    },
    animationDuration: 260,
    animationDelay: Math.min(index, 4) * 25,
  }),
  pop: () => ({
    ...moving,
    animationName: { from: { transform: [{ scale: 0 }] }, to: { transform: [{ scale: 1 }] } },
    animationDuration: 260,
    animationTimingFunction: cubicBezier(0.3, 1.5, 0.5, 1),
  }),
  appear: () => ({
    ...moving,
    animationName: { from: { opacity: 0 }, to: { opacity: 1 } },
    animationDuration: 160,
  }),
  /** Marks on a chart, once its line has been drawn. */
  late: () => ({ ...enter.appear(), animationDuration: 260, animationDelay: 420 }),
}
export type Entrance = keyof typeof enter
