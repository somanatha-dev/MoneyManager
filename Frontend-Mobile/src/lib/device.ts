import * as Device from 'expo-device'
import { deviceSafe } from './secret'

/** "Google Pixel 8". The model only, never the name that somebody gave their phone. */
export function modelOf() {
  const brand = Device.brand ?? ''
  const model = Device.modelName ?? ''
  const known = !model || model.toLowerCase().startsWith(brand.toLowerCase())
  const full = known ? model || brand : brand + ' ' + model
  return full.replace(/^./, (letter) => letter.toUpperCase()).slice(0, 40)
}

/** "Android 17" */
export const systemOf = () => [Device.osName, Device.osVersion].filter(Boolean).join(' ').slice(0, 40)

type Keys = Record<string, string>
/** More accounts than this were never on one phone. The oldest key goes first. */
const mostKeys = 8
function readKeys(): { keys: Keys; old?: string } {
  const text = deviceSafe.read()
  if (!text) return { keys: {} }
  // Before there could be several accounts, the phone had one key.
  if (!text.startsWith('{')) return { keys: {}, old: text }
  try {
    return { keys: JSON.parse(text) }
  } catch {
    return { keys: {} }
  }
}
const named = (email = '') => email.trim().toLowerCase()
function writeKeys(keys: Keys) {
  try {
    deviceSafe.write(JSON.stringify(Object.fromEntries(Object.entries(keys).slice(-mostKeys))))
  } catch {
    // Then it is a new device the next time.
  }
}

/**
 * How this phone says which one it is when somebody signs in. Each account has a key of its own, so nothing shows the
 * server that they are on the same phone. The keys stay here after signing out, and open nothing.
 */
export const thisPhone = {
  about(email?: string) {
    const { keys, old } = readKeys()
    const key = keys[named(email)] ?? old
    return { name: modelOf(), ...(key ? { key } : {}) }
  },
  keep(key: string, email?: string) {
    const { [named(email)]: _, ...others } = readKeys().keys
    writeKeys({ ...others, [named(email)]: key })
  },
  /** The same account has another address from now on. */
  moved(from: string, to: string) {
    const { keys, old } = readKeys()
    const key = keys[named(from)] ?? old
    if (key) writeKeys({ ...keys, [named(to)]: key })
  },
}
