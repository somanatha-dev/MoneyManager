import 'react-native-gesture-handler/jestSetup'
import { setUpTests } from 'react-native-reanimated'

setUpTests()
// In tests this library has a stand-in, which knows such values only inside of components.
jest.mock('react-native-reanimated', () => {
  const standIn = jest.requireActual('react-native-reanimated/mock')
  return { ...standIn, makeMutable: standIn.useSharedValue }
})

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
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 1,
  getItem: (name: string) => mockSecrets.get(name) ?? null,
  setItem: (name: string, value: string) => void mockSecrets.set(name, value),
  deleteItemAsync: async (name: string) => void mockSecrets.delete(name),
}))
// Whether there is a connection. Tests say when that changes.
const mockWatching = new Set<(state: object) => void>()
jest.mock('expo-network', () => ({
  addNetworkStateListener(listener: (state: object) => void) {
    mockWatching.add(listener)
    return { remove: () => mockWatching.delete(listener) }
  },
}))
export const network = (isConnected: boolean) =>
  mockWatching.forEach((listener) => listener({ isConnected, isInternetReachable: isConnected }))
jest.mock('@/lib/server', () => ({ server: 'https://money.test' }))
