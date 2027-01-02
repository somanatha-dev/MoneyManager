import * as Crypto from 'expo-crypto'
import * as ScreenCapture from 'expo-screen-capture'
import { useEffect, useSyncExternalStore } from 'react'
import { AppState as Phone, Platform } from 'react-native'
import { scan } from '@/lib/finger'
import { lockSafe } from '@/lib/secret'

// The app lock. It opens one account on this phone and has nothing to do with signing in. Each account has its own or none,
// and the server never hears of it.

/** Six digits on large keys, or a password with letters. */
export type LockKind = 'digits' | 'text'
type Kept = {
  who: string
  kind: LockKind
  salt: string
  hash: string
  /** The finger opens it too. */
  finger: boolean
  /** Seconds in the background before it locks. */
  after: number
  /** Nothing to see in the list of recent apps, and no screenshots. */
  hide: boolean
  /** Wrong tries in a row, and when the next one is allowed. */
  wrong: number
  until: number
}
type State = {
  kept: Kept | null
  locked: boolean
  /** In the background. The page is covered already, so nothing flashes up when somebody comes back. */
  covered: boolean
}

export const pinLength = 6
export const shortest = 6
export const lockTimes = { 'At once': 0, '1 minute': 60, '5 minutes': 300 } as const

/** After this many wrong tries the password no longer opens it. Guessing all of six digits would take a million. */
export const mostWrong = 10
const pauses = [0, 0, 0, 0, 0, 30, 60, 120, 300, 300]
const pauseAfter = (wrong: number) => (pauses[wrong] ?? 0) * 1000

const isKept = (value: any): value is Kept => !!value && typeof value.who === 'string' && typeof value.hash === 'string'
function readFrom(place: ReturnType<typeof lockSafe>): Kept | null {
  try {
    const value = JSON.parse(place.read() ?? 'null')
    return isKept(value) ? value : null
  } catch {
    return null
  }
}
/** Where the lock of an account is. The one from before there could be several stays where it always was. */
const placeOf = (who: string) => (readFrom(lockSafe())?.who === who ? lockSafe() : lockSafe(who))

let state: State = { kept: null, locked: false, covered: false }
const listeners = new Set<() => void>()
function set(change: Partial<State>) {
  state = { ...state, ...change }
  for (const listener of listeners) listener()
}
/** Throws when the phone cannot keep it. */
function keep(next: Kept) {
  placeOf(next.who).write(JSON.stringify(next))
  set({ kept: next })
}

const hashOf = (salt: string, words: string) =>
  Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, salt + ':' + words.normalize('NFC'))
const newSalt = () => Array.from(Crypto.getRandomBytes(16), (byte) => byte.toString(16).padStart(2, '0')).join('')

/** Why these digits are too easy, or nothing. Family and friends try such ones first. */
export function tooEasy(kind: LockKind, words: string) {
  if (kind === 'text') return words.trim().length < shortest ? `Use at least ${shortest} letters, digits or signs.` : ''
  const steps = [...words].slice(1).map((digit, i) => Number(digit) - Number(words[i]))
  const isRow = steps.every((step) => step === steps[0]) && Math.abs(steps[0]) < 2
  return isRow ? 'That is easy to guess. Choose other digits.' : ''
}

// ---- Leaving the app and coming back

let left = 0
/** The window for the finger is open. Android calls that "in the background" too. */
let scanning = false
/** For this long after `from`, coming back does not lock. A clock that is set back ends it, and never makes it longer. */
let excused = { from: 0, for: 0 }
const excuse = (time: number) => (excused = { from: Date.now(), for: time })
const isExcused = () => Date.now() >= excused.from && Date.now() - excused.from < excused.for

function away() {
  if (!state.kept || state.locked) return
  left = Date.now()
  if (!scanning) set({ covered: true })
}
function back() {
  if (!left) return
  // The clock of a phone can be set back in the meantime.
  const gone = Math.abs(Date.now() - left)
  const stays = isExcused()
  left = 0
  set({ covered: false, locked: state.locked || (!!state.kept && !stays && gone >= state.kept.after * 1000) })
}

export const lock = {
  get: () => state,
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => void listeners.delete(listener)
  },

  /** Another account is open from now on, or none. Opening one always asks for its lock. */
  use(who: string) {
    const kept = who ? readFrom(placeOf(who)) : null
    const mine = kept?.who === who ? kept : null
    left = 0
    set({ kept: mine, locked: !!mine, covered: false })
  },
  /** Nothing of this account stays here. */
  forget(who: string) {
    placeOf(who).remove()
    if (state.kept?.who === who) set({ kept: null, locked: false, covered: false })
  },

  /** How long until the next try, in milliseconds. Never longer than the pause itself, whatever the clock says. */
  wait: () => Math.min(Math.max(0, (state.kept?.until ?? 0) - Date.now()), pauseAfter(state.kept?.wrong ?? 0)),
  /** Too many wrong tries. Only the finger or the password for signing in open it now. */
  isBlocked: () => (state.kept?.wrong ?? 0) >= mostWrong,

  async check(words: string) {
    const { kept } = state
    if (!kept) return true
    if (lock.isBlocked() || lock.wait()) return false
    // Counted before it is compared. Closing the app in between must not give a free try.
    const counted = { ...kept, wrong: kept.wrong + 1 }
    keep(counted)
    if ((await hashOf(kept.salt, words)) !== kept.hash) {
      keep({ ...counted, until: Date.now() + pauseAfter(counted.wrong) })
      return false
    }
    keep({ ...counted, wrong: 0, until: 0 })
    return true
  },
  async finger(why: string) {
    scanning = true
    // Not for as long as it takes: if a phone never answers, the app must still lock.
    excuse(60_000)
    const answer = await scan(why)
    scanning = false
    // The window closes a moment later, and that looks like coming back to the app.
    excuse(3000)
    if (answer === 'yes' && state.kept?.wrong) keep({ ...state.kept, wrong: 0, until: 0 })
    return answer
  },
  open() {
    scanning = false
    set({ locked: false })
  },

  async turnOn({ who, kind, words, finger }: Pick<Kept, 'who' | 'kind' | 'finger'> & { words: string }) {
    const salt = newSalt()
    const { after = 60, hide = true } = state.kept?.who === who ? state.kept : {}
    keep({ ...{ who, kind, salt, finger, after, hide }, hash: await hashOf(salt, words), wrong: 0, until: 0 })
  },
  change(patch: Partial<Pick<Kept, 'finger' | 'after' | 'hide'>>) {
    if (state.kept) keep({ ...state.kept, ...patch })
  },
  turnOff() {
    if (state.kept) lock.forget(state.kept.who)
  },

  /** For a window of the phone that the app itself opens, such as the one for sharing a file. */
  async outside<T>(task: () => Promise<T>) {
    excuse(5 * 60_000)
    try {
      return await task()
    } finally {
      excuse(3000)
    }
  },
}

/** The lock of whoever is signed in. Somebody else on this phone has nothing to do with it. */
export function useLock(who: string) {
  const { kept, locked, covered } = useSyncExternalStore(lock.subscribe, lock.get)
  const mine = kept?.who === who ? kept : null
  return { mine, locked: !!mine && locked, covered: !!mine && covered }
}

/** Follows the phone, and keeps the figures out of its list of recent apps. */
export function useLockWatch(who: string) {
  const { mine } = useLock(who)
  const hidden = !!mine?.hide
  useEffect(() => {
    const listener = Phone.addEventListener('change', (now) => {
      if (now === 'active') back()
      else if (now === 'background') away()
    })
    return () => listener.remove()
  }, [])
  useEffect(() => {
    if (!hidden || Platform.OS === 'web') return
    ScreenCapture.preventScreenCaptureAsync('lock').catch(() => {})
    return () => void ScreenCapture.allowScreenCaptureAsync('lock').catch(() => {})
  }, [hidden])
}
