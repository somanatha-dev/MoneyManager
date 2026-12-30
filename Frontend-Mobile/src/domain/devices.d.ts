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
}
export type DeviceActions = {
  list: () => Promise<Device[]>
  signOut: (device: Device) => Promise<unknown>
  signOutOthers: () => Promise<unknown>
}
export const devicesOf: (account: Account) => DeviceActions
export const deviceName: (device: Device) => string
export const deviceIcon: (device: Device) => string
export function aboutDevice(device: Device, today: string): string
