/** Does something once the phone has nothing else to do, so that nobody waits for it. Gives back how to stop it. */
export function whenQuiet(work: () => void) {
  if (typeof requestIdleCallback !== 'function') {
    const timer = setTimeout(work, 50)
    return () => clearTimeout(timer)
  }
  const waiting = requestIdleCallback(work, { timeout: 2000 })
  return () => cancelIdleCallback(waiting)
}
