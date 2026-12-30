import * as Updates from 'expo-updates'
import { isOwn } from '@/lib/version'
import { account } from './account'

// Small fixes over the air. The phone itself looks for one each time the app starts, and uses it from the next start on.
// So the app opens at once, and never changes under somebody's hands. See DEPLOY.md, Small fixes.

/** Only the finished app gets them. Expo Go and a browser always show what is on this computer. */
const isOn = isOwn && Updates.isEnabled
const hour = 3600_000
let looked = Date.now()

async function download() {
  const { isAvailable, isRollBackToEmbedded } = await Updates.checkForUpdateAsync()
  if (isAvailable || isRollBackToEmbedded) await Updates.fetchUpdateAsync()
}

/** For an app that stays open for days. What it finds waits for the next start as well. */
export async function lookForFix() {
  // The clock of a phone can also be set back.
  if (!isOn || Math.abs(Date.now() - looked) < hour) return
  looked = Date.now()
  // Without a connection, or while Expo does not answer, there is simply nothing new.
  await download().catch(() => {})
}

/** Fixes reach the super admin's phone first, and go to everybody once they work there. */
export const firstToTry = {
  /** Nothing where there is no choice. */
  on: isOn ? Updates.channel === 'preview' : null,
  /** Starts the app again, because it may have to go back to what everybody has. */
  async set(on: boolean) {
    Updates.setUpdateRequestHeadersOverride(on ? { 'expo-channel-name': 'preview' } : null)
    await download().catch(() => {})
    account.flush()
    await Updates.reloadAsync()
  },
}
