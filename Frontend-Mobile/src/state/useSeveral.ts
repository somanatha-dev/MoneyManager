import { useEffect, useEffectEvent, useSyncExternalStore } from 'react'
import { AppState as Phone } from 'react-native'
import { onConnected } from '@/lib/connection'
import { several } from './account'

/** The accounts on this phone, and whether one of them is being chosen or added. */
export const useSeveral = () => useSyncExternalStore(several.subscribe, several.get)

/** While the circles are on screen, the accounts behind them get ready. */
export function usePrepared() {
  const { list } = useSeveral()
  useEffect(() => several.prepare(), [list])
}

/** After this long away, whoever comes back may be somebody else, or want another account. */
const longAway = 15 * 60_000

/** Comes back to the circles after a while, and sends what the other accounts still have. `busy` is when something is open. */
export function useSeveralWatch(busy: boolean) {
  const returned = useEffectEvent((away: number) => {
    // What somebody has half typed stays where it is.
    if (away >= longAway && !busy) several.choose()
    several.sendRest()
  })
  useEffect(() => {
    let left = 0
    several.sendRest()
    const listener = Phone.addEventListener('change', (now) => {
      if (now === 'background') left = Date.now()
      // The clock of a phone can be set back in the meantime.
      else if (now === 'active' && left) {
        const away = Math.abs(Date.now() - left)
        left = 0
        returned(away)
      }
    })
    const stop = onConnected(several.sendRest)
    return () => {
      listener.remove()
      stop()
    }
  }, [])
}
