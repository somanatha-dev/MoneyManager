import 'react-native-gesture-handler/jestSetup'
import { setUpTests } from 'react-native-reanimated'

setUpTests()

// On a phone this is a small database. Tests only need something that remembers.
jest.mock('expo-sqlite/localStorage/install', () => ({}))
const kept = new Map<string, string>()
Object.defineProperty(globalThis, 'localStorage', {
  value: {
    getItem: (name: string) => kept.get(name) ?? null,
    setItem: (name: string, value: string) => void kept.set(name, String(value)),
    removeItem: (name: string) => void kept.delete(name),
    clear: () => kept.clear(),
  },
})

// The phone keeps this one encrypted.
const mockSecrets = new Map<string, string>()
jest.mock('expo-secure-store', () => ({
  getItem: (name: string) => mockSecrets.get(name) ?? null,
  setItem: (name: string, value: string) => void mockSecrets.set(name, value),
  deleteItemAsync: async (name: string) => void mockSecrets.delete(name),
}))
process.env.EXPO_PUBLIC_API_URL = 'https://money.test'
