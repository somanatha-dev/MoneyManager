import { useEffect, useState, useSyncExternalStore } from 'react'
import { Linking, AppState as Phone } from 'react-native'
import { request } from '@/lib/api'
import { onConnected } from '@/lib/connection'
import { build } from '@/lib/version'
import { lookForFix } from './fixes'
import { disk } from './store'

/** What the server knows about new versions. See Backend/src/services/release.js. */
export type Release = {
  latest: { version: string; build: number }
  minimum: { build: number }
  url: string
  notes: string
}
type State = {
  /** A newer version that was not put away. */
  newer: Release | null
  /** The newest version, when this one may no longer be used. */
  needed: Release | null
}

const day = 86400_000
const nothing: State = { newer: null, needed: null }
let state = nothing
let release: Release | null = null
let answered = 0
let asking = false
const listeners = new Set<() => void>()

/** The answer, unless it is not one. Then it is as if there were nothing new. */
function read(data: any): Release | null {
  const { latest, minimum, url, notes } = data ?? {}
  const isGood =
    typeof latest?.version === 'string' &&
    Number.isInteger(latest.build) &&
    Number.isInteger(minimum?.build) &&
    // Whatever the server says, nobody is asked for a version that is still too old.
    minimum.build <= latest.build &&
    /^https:\/\/\S+$/.test(url)
  return isGood ? { latest, minimum, url, notes: typeof notes === 'string' ? notes : '' } : null
}
function update() {
  const isPutAway = () => {
    const later = disk.read('update')
    return later?.build === release!.latest.build && Date.now() < later.until
  }
  const isNewer = build != null && !!release && release.latest.build > build
  const isNeeded = isNewer && release!.minimum.build > build!
  state = { newer: isNewer && !isPutAway() ? release : null, needed: isNeeded ? release : null }
  for (const listener of listeners) listener()
}
/** Asks once a day. While this version is too old it asks each time, in case that has changed. */
async function ask(now = false) {
  if (build == null || asking || (!now && !state.needed && Date.now() - answered < day)) return
  asking = true
  try {
    release = read((await request('/app')).data)
    answered = Date.now()
    update()
  } catch {
    // Without a connection everybody can carry on. What they enter waits on this phone.
    if (!state.needed) return
    release = null
    answered = 0
    update()
  } finally {
    asking = false
  }
}

export const releases = {
  get: () => state,
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => void listeners.delete(listener)
  },
  ask,
  /** For a week, or until there is an even newer one. */
  putAway() {
    if (release) disk.write('update', { build: release.latest.build, until: Date.now() + 7 * day })
    update()
  },
}
export const useRelease = () => useSyncExternalStore(releases.subscribe, releases.get)

/** Asks when the app opens, when it comes back, and when there is a connection again. */
export function useReleaseCheck() {
  useEffect(() => {
    void ask()
    const listener = Phone.addEventListener('change', (state) => {
      if (state !== 'active') return
      void ask()
      void lookForFix()
    })
    const stop = onConnected(() => void ask())
    return () => {
      listener.remove()
      stop()
    }
  }, [])
}

/** Opens the download in the browser. `problem` has words for when this phone cannot do that. */
export function useDownload({ url }: Release) {
  const [problem, setProblem] = useState('')
  const start = () =>
    Linking.openURL(url).then(
      () => setProblem(''),
      () => setProblem('This phone could not open the download. Type this address into your browser: ' + url)
    )
  return { problem, start }
}
