import type { Account } from './account.js'

/** One phone or browser where somebody is signed in. */
export type Device = {
  id: string
  /** Empty when nobody knows it. */
  name: string
  channel: 'web' | 'native'
  /** The version of the phone app and its build. */
  app?: string
  first: string
  seen: string
  /** The one that asks. */
  current: boolean
  /** Not signed in, but it needs no code until this day. */
  knownUntil?: string
}
export type DeviceActions = {
  list: () => Promise<Device[]>
  signOut: (device: Device) => Promise<unknown>
  signOutOthers: () => Promise<unknown>
}
export const devicesOf: (account: Account) => DeviceActions
export const deviceName: (device: Device) => string
export const deviceIcon: (device: Device) => string
/** On the button, on the one that asks again, and while it happens. */
export const endWords: (device: Device) => [string, string, string]
export const endQuestion: (device: Device) => string
export const endedText: (device: Device) => string
export function aboutDevice(device: Device, today: string): string
