/** Splits #rrggbbaa, because gradient stops take the see-through part on its own. */
export const split = (hex: string) => ({
  color: hex.slice(0, 7),
  opacity: hex.length > 7 ? parseInt(hex.slice(7), 16) / 255 : 1,
})

/** A colour between two others. `share` runs from 0 to 1. */
export function mix(from: string, to: string, share: number) {
  const part = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16)
  return (
    'rgb(' + [0, 1, 2].map((i) => Math.round(part(from, i) + (part(to, i) - part(from, i)) * share)).join(',') + ')'
  )
}
