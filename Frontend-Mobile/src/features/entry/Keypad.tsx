import { View } from 'react-native'
import { Icon } from '@/components/Icon'
import { Press, type PressProps } from '@/components/Press'
import { Text } from '@/components/Text'
import { createStyles, useColors } from '@/theme/ThemeProvider'
import { display, fonts } from '@/theme/type'

const rows = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['.', '0', '00'],
]
export const keyGap = 6

type KeypadProps = {
  /** A digit, `.`, `00`, `back` or `clear`. */
  type: (key: string) => void
  /** Height of one key. */
  size: number
  ready: boolean
  saveLabel: string
  save: () => void
  next?: () => void
}

/** Large keys at the thumb, with Save beside them. */
export function Keypad({ type, size, ready, saveLabel, save, next }: KeypadProps) {
  const styles = useStyles()
  const c = useColors()
  const key = { height: size, borderRadius: Math.min(22, size * 0.42) }
  const tool = [key, { flex: 0, flexBasis: size }]
  return (
    <View style={styles.pad}>
      <View style={styles.numbers}>
        {rows.map((row) => (
          <View key={row[0]} style={styles.row}>
            {row.map((digit) => (
              <Key key={digit} label={digit === '.' ? 'Decimal point' : digit} style={key} onPress={() => type(digit)}>
                <Text tight style={display(26, -0.02)}>
                  {digit}
                </Text>
              </Key>
            ))}
          </View>
        ))}
      </View>
      <View style={styles.actions}>
        <Key
          label="Delete"
          accessibilityHint="Hold to clear the amount"
          style={tool}
          onPress={() => type('back')}
          onLongPress={() => type('clear')}
        >
          <Icon name="back" size={25} />
        </Key>
        {next && (
          <Key label="Save and next" style={tool} onPress={next}>
            <Text kind="button" tight center style={styles.next}>
              {'Save and\nnext'}
            </Text>
          </Key>
        )}
        <Press
          label={saveLabel}
          haptic="tap"
          onPress={save}
          style={[styles.key, styles.save, ready && { backgroundColor: c.action }]}
        >
          <Text
            tight
            center
            style={{ fontFamily: fonts.strong, fontSize: 18, lineHeight: 23, color: ready ? c.onAction : c.muted }}
          >
            {saveLabel}
          </Text>
        </Press>
      </View>
    </View>
  )
}

function Key(props: PressProps) {
  const styles = useStyles()
  return <Press haptic="tap" shrink={0.93} {...props} style={[styles.key, props.style]} />
}

const useStyles = createStyles((c) => ({
  pad: { flexDirection: 'row', gap: keyGap },
  numbers: { flex: 3, gap: keyGap },
  row: { flexDirection: 'row', gap: keyGap },
  actions: { flex: 1.12, gap: keyGap },
  key: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.key },
  save: { flexGrow: 1, borderRadius: 22, paddingHorizontal: 6 },
  next: { color: c.accentText, fontSize: 14.5, lineHeight: 17 },
}))
