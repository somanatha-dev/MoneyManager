import { useWindowDimensions } from 'react-native'
import { useSafeAreaFrame } from 'react-native-safe-area-context'

/** The size of the whole screen. */
export function useScreen() {
  const window = useWindowDimensions()
  const frame = useSafeAreaFrame()
  // On Android the window can leave out the bars at the edges, so the frame is the one to trust.
  // The browser version and the tests have no frame.
  return frame.width ? frame : window
}
