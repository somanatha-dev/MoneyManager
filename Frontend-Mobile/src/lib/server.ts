import Constants from 'expo-constants'
import { Platform } from 'react-native'
import { server as real } from './address.json'
import { isOwn } from './version'

/** The computer the app was loaded from while it is being made. A finished app was not loaded from one. */
const computer = Constants.expoConfig?.hostUri
const nearby = Platform.OS === 'web' ? '' : computer ? 'http://' + computer : undefined

/**
 * In development, requests go to that computer, which passes them on to its own backend. See metro.config.js. Nothing that
 * is only tried out ends up at the real server, because only the finished app knows it. Its address is part of the code
 * and not a setting, so an update over the air can never be without it.
 */
export const server = nearby ?? (isOwn ? real : undefined)
