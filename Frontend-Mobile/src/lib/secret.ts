import { deleteItemAsync, getItem, setItem, WHEN_UNLOCKED_THIS_DEVICE_ONLY } from 'expo-secure-store'

/** A place that the phone keeps encrypted, apart from everything else. It never moves to another phone with a backup. */
const safe = (name: string) => ({
  read(): string | null {
    try {
      return getItem(name)
    } catch {
      return null
    }
  },
  write: (value: string) => setItem(name, value, { keychainAccessible: WHEN_UNLOCKED_THIS_DEVICE_ONLY }),
  remove: () => void deleteItemAsync(name).catch(() => {}),
})

/** What proves to the server that this phone is signed in. */
export const secret = safe('moneymanager.session')
/** How the server knows this phone again when somebody signs in, see device.ts. */
export const deviceSafe = safe('moneymanager.device')
/** The app lock, see state/lock.ts. */
export const lockSafe = safe('moneymanager.lock')
