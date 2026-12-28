import { StyleSheet, View } from 'react-native'
import { Text } from '../Text'

export type Mark = { key: string | number; text: string; at: number; edge?: 'start' | 'end' }

/** Labels under a chart. `at` is a share of the width, from 0 to 100. */
export function Axis({ marks }: { marks: Mark[] }) {
  return (
    <View style={styles.axis} importantForAccessibility="no-hide-descendants" aria-hidden>
      {marks.map(({ key, text, at, edge }) => (
        <Text
          key={key}
          kind="small"
          numberOfLines={1}
          style={[
            styles.mark,
            edge === 'start' ? styles.start : edge === 'end' ? styles.end : [styles.middle, { left: `${at}%` }],
          ]}
        >
          {text}
        </Text>
      ))}
    </View>
  )
}
const styles = StyleSheet.create({
  axis: { height: 26 },
  mark: { position: 'absolute', top: 6 },
  start: { left: 0 },
  end: { right: 0 },
  middle: { width: 60, marginLeft: -30, textAlign: 'center' },
})
