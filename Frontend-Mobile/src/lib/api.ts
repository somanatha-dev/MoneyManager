import Constants from 'expo-constants'
import { Platform } from 'react-native'
import { clock } from '@/domain/model.js'

/** In development, requests go to the computer the app was loaded from. See metro.config.js. */
const computer = Constants.expoConfig?.hostUri
const nearby = Platform.OS === 'web' ? '' : computer && 'http://' + computer
const server = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '') || nearby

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
}
export type Answer<T> = { data: T; meta: { asOf: string } & Record<string, any> }

/** How far this phone's clock is behind the server's. The server refuses entries from the future. */
let behind = 0
export const serverTime = () => Date.now() + behind

/** Asks the server. Whatever goes wrong comes back as an ApiError with words for the person. */
export async function request<T = any>(path: string, options: Options = {}): Promise<Answer<T>> {
  const { method = 'GET', body, headers, token, seconds = 20 } = options
  if (server === undefined) throw new ApiError('This version of the app was built without a server address.')
  const control = new AbortController()
  const timer = setTimeout(() => control.abort(), seconds * 1000)
  let response: Response
  let answer: any
  try {
    response = await fetch(server + '/api/v1' + path, {
      method,
      signal: control.signal,
      headers: {
        'X-Client': 'native',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
    })
    answer = await response.json()
  } catch {
    throw new ApiError('No connection. Check your internet and try again.')
  } finally {
    clearTimeout(timer)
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
