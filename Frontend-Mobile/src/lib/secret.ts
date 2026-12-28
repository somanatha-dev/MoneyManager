import { deleteItemAsync, getItem, setItem } from 'expo-secure-store'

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
  write: (value: string) => setItem(name, value),
  remove: () => void deleteItemAsync(name).catch(() => {}),
}
