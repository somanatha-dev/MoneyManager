import Svg, { Path } from 'react-native-svg'
import { useColors } from '@/theme/ThemeProvider'
import { glyphs } from './glyphs.js'

export function Icon({
  name,
  size = 20,
  weight = 1.75,
  color,
}: {
  name: string
  size?: number
  weight?: number
  color?: string
}) {
  const colors = useColors()
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d={glyphs[name] || glyphs.tag}
        stroke={color || colors.ink}
        strokeWidth={weight}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  )
}

export function BrandMark({ width = 38, color }: { width?: number; color?: string }) {
  const { accent } = useColors()
  return (
    <Svg width={width} height={(width * 25) / 34} viewBox="0 0 34 25" fill="none">
      <Path
        d="M3 20 9 6Q10 4 11 6L17 18 22 6Q23 4 24 6L31 20"
        stroke={color || accent}
        strokeWidth={5.4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  )
}
