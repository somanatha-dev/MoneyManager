// The only place that talks to the server. A cookie says who is asking, and no script can read it.
import { clock } from '../domain/model.js'

const failure = (message, status = 0, code = '') => Object.assign(new Error(message), { status, code })

/** How far this computer's clock is behind the server's. The server refuses entries from the future. */
let behind = 0
export const serverTime = () => Date.now() + behind

/** Reads an answer. Whatever went wrong becomes an error with words for the person. */
async function read(response) {
  let answer
  try {
    answer = await (await response).json()
  } catch {
    throw failure('No connection. Check your internet and try again.')
  }
  const { ok, status } = await response
  if (!ok) {
    const { message = 'Something went wrong. Try again.', code } = answer?.error ?? {}
    throw failure(message, status, code)
  }
  return answer
}

/** index.html asks for the figures while the app itself is still loading. This is that answer. */
export async function opening() {
  const answer = await read(window.opening)
  // Both are India's time, written the same way.
  behind = Date.parse(answer.meta.asOf) - Date.parse(clock())
  return answer
}

/** Every change carries this, so that no other website can make one in this person's name. */
let guard
export const readGuard = () =>
  (guard ??= read(fetch('/api/v1/auth/csrf')).then(
    ({ data }) => data.csrf,
    (error) => {
      guard = null
      throw error
    }
  ))

export async function request(path, { method = 'GET', body, headers, seconds = 20, signal } = {}) {
  const changes = method !== 'GET'
  const text = body ? JSON.stringify(body) : undefined
  const send = async () =>
    read(
      fetch('/api/v1' + path, {
        method,
        body: text,
        signal: AbortSignal.any([AbortSignal.timeout(seconds * 1000), ...(signal ? [signal] : [])]),
        // A small change still arrives when the tab is closed right after it.
        keepalive: changes && (text?.length ?? 0) < 30000,
        headers: {
          ...(text ? { 'Content-Type': 'application/json' } : {}),
          ...(changes ? { 'X-CSRF-Token': await readGuard() } : {}),
          ...headers,
        },
      })
    )
  try {
    return await send()
  } catch (error) {
    if (error.code !== 'CSRF') throw error
    guard = null
    return send()
  }
}
