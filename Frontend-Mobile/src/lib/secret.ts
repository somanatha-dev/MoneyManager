import { deleteItemAsync, getItem, setItem, WHEN_UNLOCKED_THIS_DEVICE_ONLY } from 'expo-secure-store'

// What proves to the server that this phone is signed in. The phone keeps it encrypted, apart from everything else.
const name = 'moneymanager.session'

export const secret = {
  read(): string | null {
    try {
      return getItem(name)
    } catch {
      return null
    }
  },
  // It never moves to another phone with a backup.
  write: (value: string) => setItem(name, value, { keychainAccessible: WHEN_UNLOCKED_THIS_DEVICE_ONLY }),
  remove: () => void deleteItemAsync(name).catch(() => {}),
}
