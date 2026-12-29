import { addNetworkStateListener } from 'expo-network'

/** Calls `listener` when this phone gets a connection. It returns what stops it. */
export function onConnected(listener: () => void) {
  const watching = addNetworkStateListener(({ isConnected, isInternetReachable }) => {
    if (isConnected && isInternetReachable !== false) listener()
  })
  return () => watching.remove()
}
