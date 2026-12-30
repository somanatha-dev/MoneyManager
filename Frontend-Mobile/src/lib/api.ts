import Constants from 'expo-constants'
import { Platform } from 'react-native'
import { clock } from '@/domain/model.js'
import { appHeader } from './version'

/** The computer the app was loaded from while it is being made. A finished app was not loaded from one. */
const computer = Constants.expoConfig?.hostUri
const nearby = Platform.OS === 'web' ? '' : computer ? 'http://' + computer : undefined
/**
 * In development, requests go to that computer, which passes them on to its own backend. See metro.config.js. No setting
 * can send them to the real server, so nothing that is only tried out ends up there. A finished app only knows the
 * address it was built with. See eas.json.
 */
const server = nearby ?? (process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '') || undefined)

export class ApiError extends Error {
  constructor(
    message: string,
    /** 0 when there was no answer at all. */
    readonly status = 0,
    readonly code = ''
  ) {
    super(message)
  }
}

export type Options = {
  method?: string
  body?: object | null
  headers?: Record<string, string>
  token?: string | null
  /** How long to wait for an answer. */
  seconds?: number
  /** Stops waiting early. */
  signal?: AbortSignal
}
export type Answer<T> = { data: T; meta: { asOf: string } & Record<string, any> }

/** How far this phone's clock is behind the server's. The server refuses entries from the future. */
let behind = 0
export const serverTime = () => Date.now() + behind

/** Asks the server. Whatever goes wrong comes back as an ApiError with words for the person. */
export async function request<T = any>(path: string, options: Options = {}): Promise<Answer<T>> {
  const { method = 'GET', body, headers, token, seconds = 20, signal } = options
  if (server === undefined) throw new ApiError('This version of the app was built without a server address.')
  const control = new AbortController()
  const stop = () => control.abort()
  const timer = setTimeout(stop, seconds * 1000)
  if (signal?.aborted) stop()
  signal?.addEventListener('abort', stop)
  let response: Response
  let answer: any
  let words = 'No connection. Check your internet and try again.'
  try {
    response = await fetch(server + '/api/v1' + path, {
      method,
      signal: control.signal,
      // The key below says who is asking. A cookie that a host in between hands out would only confuse the server.
      credentials: 'omit',
      headers: {
        'X-Client': 'native',
        'X-App': appHeader,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
    })
    // Something answered, but not our server: it is starting, or being replaced by a new version.
    if (response.status >= 500) words = 'MoneyManager is not answering right now. Try again in a minute.'
    answer = await response.json()
  } catch {
    throw new ApiError(words)
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', stop)
  }
  if (!response.ok) {
    const { message = 'Something went wrong. Try again.', code } = answer?.error ?? {}
    throw new ApiError(message, response.status, code)
  }
  // Both are India's time, written the same way.
  const now = Date.parse(answer.meta?.asOf)
  if (now) behind = now - Date.parse(clock())
  return answer
}
