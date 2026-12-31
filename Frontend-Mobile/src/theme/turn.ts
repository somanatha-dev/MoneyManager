import type { Scheme, Tokens } from './palette'

/** A press on the screen, as buttons report it. */
export type Point = { absoluteX: number; absoluteY: number }
export type Turn = {
  now: Scheme
  to: Scheme
  /** The new colours. */
  page: Pick<Tokens, 'canvas' | 'accent'>
  from?: Point
  /** Switches the colours. It runs while the new ones cover the whole screen. */
  change: () => void
}

/** Holds the one listener there is at a time. */
function signal<T extends unknown[]>() {
  let listener: ((...values: T) => void) | null = null
  return {
    listen(next: (...values: T) => void) {
      listener = next
      return () => {
        if (listener === next) listener = null
      }
    },
    send(...values: T) {
      listener?.(...values)
      return !!listener
    },
  }
}
const turns = signal<[Turn]>()
const drawn = signal<[]>()

/** For the layer over the whole app that shows the new colours spreading. */
export const onTurn = turns.listen
/** Calls back once the screens stand in their new colours. */
export const onDrawn = drawn.listen
export const themeDrawn = drawn.send

/** Changes the theme. Without that layer, or when it looks the same, the setting simply changes. */
export function turnTheme(turn: Turn) {
  if (turn.now === turn.to || !turns.send(turn)) turn.change()
}
