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

/** How this phone says which one it is when somebody signs in. The key stays here after signing out, and opens nothing. */
export const thisPhone = {
  about() {
    const key = deviceSafe.read()
    return { name: modelOf(), ...(key ? { key } : {}) }
  },
  keep(key: string) {
    try {
      deviceSafe.write(key)
    } catch {
      // Then it is a new device the next time.
    }
  },
}
