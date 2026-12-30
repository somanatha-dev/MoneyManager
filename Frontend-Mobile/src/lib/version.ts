import * as Application from 'expo-application'
import Constants from 'expo-constants'
import * as Updates from 'expo-updates'
import { Platform } from 'react-native'

/** Expo Go and a browser show this app too. The version and build they report are their own. */
export const isOwn = Application.applicationId === 'in.falconaut.moneymanager'

/**
 * Expo raises it with every build of the app. Nothing where there is no build of our own, and then the app never looks for
 * a newer one. To try that out while developing, EXPO_PUBLIC_PRETEND_BUILD can say one.
 */
export const build: number | null =
  Number(isOwn ? Application.nativeBuildVersion : process.env.EXPO_PUBLIC_PRETEND_BUILD) || null

export const version = (isOwn && Application.nativeApplicationVersion) || Constants.expoConfig?.version || '0'
/** The fix that came over the air and is running now. Nothing while the app runs as it was installed. */
export const fix =
  isOwn && !Updates.isEmbeddedLaunch && Updates.updateId
    ? { id: Updates.updateId.slice(0, 8), made: Updates.createdAt }
    : null

/** Goes along with every request, so that the server knows how old an app is. Version 1 did not say it. */
export const appHeader = `${Platform.OS} ${version} (${build ?? 'dev'})${fix ? ' update-' + fix.id : ''}`
