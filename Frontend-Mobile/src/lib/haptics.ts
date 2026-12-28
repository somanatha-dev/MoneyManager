import * as Haptics from 'expo-haptics'
import { Platform } from 'react-native'

// Small taps that confirm a touch. Phones without a vibration motor simply skip them.
const on = Platform.OS !== 'web'
const quietly = (feel: () => Promise<void>) => {
  if (on) feel().catch(() => {})
}

export const feel = {
  /** Moving between choices: tabs, segments, days on the dial. */
  select: () => quietly(() => Haptics.selectionAsync()),
  /** Pressing a key or a main button. */
  tap: () => quietly(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  saved: () => quietly(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  problem: () => quietly(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
}
