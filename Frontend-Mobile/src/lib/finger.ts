import * as Local from 'expo-local-authentication'

// The finger or face that opens the phone itself. The app never sees it. The phone only says whether it was the right one.

export type Finger = 'fingerprint' | 'face'

/** What this phone offers, or nothing. A simple picture of a face does not count, because a photo can fool it. */
export async function fingerOf(): Promise<Finger | null> {
  try {
    if ((await Local.getEnrolledLevelAsync()) < Local.SecurityLevel.BIOMETRIC_STRONG) return null
    const kinds = await Local.supportedAuthenticationTypesAsync()
    return kinds.includes(Local.AuthenticationType.FINGERPRINT) ? 'fingerprint' : 'face'
  } catch {
    return null
  }
}

/** `gone` when it cannot be used now: too many wrong fingers, or none are saved on this phone any more. */
const gone = new Set(['lockout', 'not_enrolled', 'not_available', 'passcode_not_set', 'no_space', 'unable_to_process'])

export async function scan(why: string): Promise<'yes' | 'no' | 'gone'> {
  try {
    const answer = await Local.authenticateAsync({
      promptMessage: why,
      cancelLabel: 'Use the password',
      // Without this the PIN of the phone would open the app too, and more people know that one.
      disableDeviceFallback: true,
      biometricsSecurityLevel: 'strong',
      requireConfirmation: false,
    })
    return answer.success ? 'yes' : gone.has(answer.error) ? 'gone' : 'no'
  } catch {
    return 'gone'
  }
}
