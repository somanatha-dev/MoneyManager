import { StyleSheet, View } from 'react-native'
import Svg, { Line } from 'react-native-svg'
import { Tile } from '@/components/cards'
import { Text } from '@/components/Text'
import { useColors } from '@/theme/ThemeProvider'

type MeterProps = {
  icon: string
  name: string
  text: string
  /** From 0 to 1. */
  share: number
  tight?: boolean
  /** The number is too small to say, so its bar has no clear end. */
  few?: boolean
  note?: string
}
/** How much of something there is, as a bar. */
export function Meter({ icon, name, text, share, tight, few, note }: MeterProps) {
  const c = useColors()
  const width = `${Math.max(2, share * 100)}%` as const
  return (
    <View style={styles.meter} accessible accessibilityLabel={[name, text, note].filter(Boolean).join(', ')}>
      <Tile icon={icon} />
      <View style={styles.side}>
        <View style={styles.words}>
          <Text kind="name">{name}</Text>
          <Text kind="sub">{text}</Text>
        </View>
        <View style={[styles.bar, styles.track, { backgroundColor: c.raisedMore }]}>
          {share > 0 && few && (
            <Svg width={width} height={8}>
              <Line x1={2} y1={4} x2="100%" y2={4} stroke={c.bar} strokeWidth={8} strokeDasharray="4 4" />
            </Svg>
          )}
          {share > 0 && !few && <View style={[styles.bar, { width, backgroundColor: tight ? c.warn : c.bar }]} />}
        </View>
        {!!note && (
          <Text kind="small" style={styles.note}>
            {note}
          </Text>
        )}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  meter: { flexDirection: 'row', gap: 14, marginTop: 16 },
  side: { flex: 1, minWidth: 0 },
  words: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    columnGap: 12,
  },
  bar: { height: 8, borderRadius: 4, overflow: 'hidden' },
  track: { marginTop: 6 },
  note: { marginTop: 5 },
})
