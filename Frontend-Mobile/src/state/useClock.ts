import { useEffect, useState } from 'react'
import { AppState } from 'react-native'
import { clock } from '@/domain/model.js'
import { serverTime } from '@/lib/api'

const minute = () => clock(serverTime()).slice(0, 16)

/** India's date and time, to the minute. Screens redraw once a minute at most. */
export function useClock() {
  const [now, setNow] = useState(minute)
  useEffect(() => {
    const refresh = () => setNow(minute())
    const timer = setInterval(refresh, 10000)
    const listener = AppState.addEventListener('change', (state) => state === 'active' && refresh())
    return () => {
      clearInterval(timer)
      listener.remove()
    }
  }, [])
  return now
}
