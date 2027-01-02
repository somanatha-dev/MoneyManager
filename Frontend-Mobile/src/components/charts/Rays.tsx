import { useId } from 'react'
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg'

const steps = [0, 1, 2, 3, 4, 5, 6, 7, 8]
const round = (n: number) => +n.toFixed(2)

type RaysProps = {
  size: number
  count: number
  /** Where they begin, and how long they are, one after the other. The drawing is 200 wide. */
  inner: number
  lengths: number[]
  weight: number
  /** Their colour on the way down, from 0 at the top to 1 at the bottom. */
  tone: (down: number) => string
}

/** The dial from Home, closed around a circle. All of it is one shape, because a phone needs a while for every single one. */
export function Rays({ size, count, inner, lengths, weight, tone }: RaysProps) {
  const id = 'rays' + useId().replace(/\W/g, '')
  const middle = inner + Math.max(...lengths) / 2
  const at = (far: number, turn: number) => `${round(100 + far * Math.sin(turn))} ${round(100 - far * Math.cos(turn))}`
  const d = Array.from({ length: count }, (_, i) => {
    const turn = (i / count) * Math.PI * 2
    return `M${at(inner, turn)}L${at(inner + lengths[i % lengths.length]!, turn)}`
  }).join('')
  return (
    <Svg width={size} height={size} viewBox="0 0 200 200">
      <Defs>
        <LinearGradient id={id} x1="0" x2="0" y1={100 - middle} y2={100 + middle} gradientUnits="userSpaceOnUse">
          {steps.map((step) => {
            const down = step / (steps.length - 1)
            return <Stop key={step} offset={round((1 - Math.cos(down * Math.PI)) / 2)} stopColor={tone(down)} />
          })}
        </LinearGradient>
      </Defs>
      <Path d={d} fill="none" stroke={`url(#${id})`} strokeWidth={weight} strokeLinecap="round" />
    </Svg>
  )
}
