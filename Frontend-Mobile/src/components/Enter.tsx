import { useState, type ComponentProps } from 'react'
import Animated, { useReducedMotion } from 'react-native-reanimated'
import { isCovered } from '@/lib/covered'
import { enter, type Entrance } from '@/theme/motion'

type EnterProps = ComponentProps<typeof Animated.View> & { as?: Entrance; index?: number }

/**
 * Something that moves into place when it is first drawn. What it looks like in the end is its own style, and the movement
 * only lies over that. So it is there even if the movement gets lost. `entering` of Reanimated makes a view invisible
 * first, and when whole pages changed at the same moment, as after signing in, it sometimes stayed that way on Android.
 */
export function Enter({ as = 'rise', index = 0, style, ...rest }: EnterProps) {
  const calm = useReducedMotion()
  const [unseen] = useState(isCovered)
  return <Animated.View style={calm || unseen ? style : [style, enter[as](index)]} {...rest} />
}
