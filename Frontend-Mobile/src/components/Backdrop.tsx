import { StyleSheet, View } from 'react-native'
import { split } from '@/theme/colour'
import type { Backdrop as Colours, Stop } from '@/theme/palette'

const percent = (share: number) => Math.round(share * 1000) / 10 + '%'

/** Phones draw these themselves, written as in CSS. */
export const gradient = (angle: number, stops: Stop[]) =>
  `linear-gradient(${angle}deg, ${stops.map(([color, at]) => `${color} ${percent(at)}`).join(', ')})`

/** The glows lie over the gradient. */
function imageOf({ angle, stops, glows }: Colours) {
  const lights = glows.map(({ x, y, rx, ry, color }) => {
    const size = `${percent(rx)} ${percent(ry)} at ${percent(x)} ${percent(y)}`
    return `radial-gradient(ellipse ${size}, ${color} 0%, ${split(color).color}00 100%)`
  })
  return [...lights, gradient(angle, stops)].join(', ')
}

// Written out once for each set of colours.
const images = new WeakMap<Colours, string>()
function imageFor(colours: Colours) {
  const image = images.get(colours) ?? imageOf(colours)
  images.set(colours, image)
  return image
}

/** Fills its parent with a gradient and soft glows. The parent clips it to its own corners. */
export function Backdrop({ colours }: { colours: Colours }) {
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundImage: imageFor(colours) }]} />
}
