import { StyleSheet, View } from 'react-native'
import Svg, { Line } from 'react-native-svg'
import { Icon } from '@/components/Icon'
import { Text } from '@/components/Text'
import { isSuper } from '@/domain/people.js'
import { letterOf, tintOf, type Listed } from '@/domain/several.js'
import { mix } from '@/theme/colour'
import { palette, slate } from '@/theme/palette'
import { fonts } from '@/theme/type'

/** The colour of an account is the same in both themes, so that everybody finds theirs at a glance. */
export function colourOf(item: Listed) {
  const { tints } = palette.light.page
  return isSuper(item)
    ? slate.light.hero.solid
    : (tints[tintOf(item) as keyof typeof tints]?.ink ?? palette.light.page.accent)
}

const count = 36
const pattern = [5, 8, 4, 10, 7, 12, 5, 9, 6, 13, 8, 5, 11]
/** The dial from Home, closed around a circle. `colours` go from the top down. */
function Dial({ size, colours: [from, to] }: { size: number; colours: [string, string] }) {
  return (
    <Svg style={StyleSheet.absoluteFill} width={size} height={size} viewBox="0 0 200 200">
      {Array.from({ length: count }, (_, i) => {
        const angle = (i / count) * Math.PI * 2 - Math.PI / 2
        const end = 82 + pattern[i % pattern.length]
        const at = (far: number) => [100 + far * Math.cos(angle), 100 + far * Math.sin(angle)]
        const [[x1, y1], [x2, y2]] = [at(82), at(end)]
        const down = 1 - Math.abs(count / 2 - i) / (count / 2)
        const line = { x1, y1, x2, y2, stroke: mix(from, to, down), strokeWidth: 4.5, strokeLinecap: 'round' as const }
        return <Line key={i} {...line} />
      })}
    </Svg>
  )
}

type CircleProps = {
  item: Listed
  size: number
  /** Around it, for the large ones. */
  dial?: [string, string]
  /** What is behind it, for the edge of the small sign. */
  ground: string
}
/** One account: its letter in its colour. The super admin has a small shield. */
export function Circle({ item, size, dial, ground }: CircleProps) {
  const inner = dial ? size * 0.74 : size
  const sign = Math.round(inner * 0.34)
  return (
    <View style={[styles.room, { width: size, height: size }]}>
      {dial && <Dial size={size} colours={dial} />}
      <View
        style={[
          styles.room,
          { width: inner, height: inner, borderRadius: inner / 2, backgroundColor: colourOf(item) },
          item.out && styles.out,
        ]}
      >
        <Text
          maxFontSizeMultiplier={1}
          style={{ color: '#ffffff', fontFamily: fonts.display, fontSize: inner * 0.42, lineHeight: inner * 0.56 }}
        >
          {letterOf(item)}
        </Text>
      </View>
      {(isSuper(item) || item.out) && (
        <View
          style={[
            styles.sign,
            {
              width: sign,
              height: sign,
              borderRadius: sign / 2,
              right: (size - inner) / 2 - sign * 0.12,
              bottom: (size - inner) / 2 - sign * 0.12,
              borderColor: ground,
              borderWidth: Math.max(2, sign * 0.09),
            },
          ]}
        >
          <Icon name={item.out ? 'lock' : 'shield'} size={sign * 0.56} color="#1b222c" weight={2.4} />
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  room: { alignItems: 'center', justifyContent: 'center' },
  out: { opacity: 0.55 },
  sign: { position: 'absolute', alignItems: 'center', justifyContent: 'center', backgroundColor: '#ffffff' },
})
