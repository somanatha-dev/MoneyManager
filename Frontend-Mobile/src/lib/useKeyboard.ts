import { useEffect, useState } from 'react'
import { Keyboard, Platform } from 'react-native'
import { useScreen } from '@/lib/useScreen'

/** How much of the lower edge of the screen the phone's keyboard covers. It is 0 while it is away. */
export function useKeyboard() {
  const [covered, setCovered] = useState(0)
  const { height } = useScreen()
  useEffect(() => {
    // Only iOS tells in advance, which lets the layout move together with the keyboard.
    const when = Platform.OS === 'ios' ? 'Will' : 'Did'
    const listeners = [
      Keyboard.addListener(`keyboard${when}Show`, ({ endCoordinates: { screenY, height: tall } }) =>
        // Android leaves the bar below the keyboard out of its height, and iOS sometimes sends no position.
        setCovered(Math.round(Math.max(tall, screenY ? height - screenY : 0)))
      ),
      Keyboard.addListener(`keyboard${when}Hide`, () => setCovered(0)),
    ]
    return () => listeners.forEach((listener) => listener.remove())
  }, [height])
  return covered
}
