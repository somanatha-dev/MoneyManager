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
  /** The circles of the accounts, one after the other. */
  bloom: (index: number) => ({
    ...moving,
    animationName: {
      from: { opacity: 0, transform: [{ translateY: 22 }, { scale: 0.72 }] },
      to: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] },
    },
    animationDuration: 480,
    animationDelay: 80 + index * 70,
    animationTimingFunction: cubicBezier(0.25, 1.3, 0.45, 1),
  }),
  appear: () => ({
    ...moving,
    animationName: { from: { opacity: 0 }, to: { opacity: 1 } },
    animationDuration: 160,
  }),
  /** The cursor behind an amount. It is there at first, so after every key it can be seen at once. */
  blink: () =>
    ({
      animationName: {
        '0%': { opacity: 1 },
        '50%': { opacity: 1 },
        '58%': { opacity: 0 },
        '92%': { opacity: 0 },
        '100%': { opacity: 1 },
      },
      animationDuration: 1100,
      animationIterationCount: 'infinite',
      animationTimingFunction: 'linear',
    }) as const,
  /** Marks on a chart, once its line has been drawn. */
  late: () => ({ ...enter.appear(), animationDuration: 260, animationDelay: 420 }),
}
export type Entrance = keyof typeof enter
