import { usePanGesture } from 'react-native-gesture-handler'
import { scheduleOnRN } from 'react-native-worklets'

/** A sideways flick: `next` for a swipe to the left, `previous` for one to the right. */
export function useSwipe(previous: () => void, next: () => void) {
  return usePanGesture({
    activeOffsetX: [-18, 18],
    failOffsetY: [-14, 14],
    onDeactivate: ({ translationX, velocityX }) => {
      'worklet'
      const flick = translationX + velocityX * 0.12
      if (flick < -60) scheduleOnRN(next)
      else if (flick > 60) scheduleOnRN(previous)
    },
  })
}
