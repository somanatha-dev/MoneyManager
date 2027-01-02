import { StyleSheet, View } from 'react-native'
import { Stepper } from '@/components/controls'
import { Text } from '@/components/Text'
import { nextNumber, perText, type NumberId } from '@/domain/rules.js'

type NumberRowProps = {
  number: NumberId
  name: string
  text?: string
  value: number
  highest: number
  change: (value: number) => void
}
/** One number with its two buttons. They stand below its name where both do not fit, or with a large text size. */
export function NumberRow({ number, name, text, value, highest, change }: NumberRowProps) {
  return (
    <View style={styles.row}>
      <View style={styles.words}>
        <Text>{name}</Text>
        {!!text && <Text kind="sub">{text}</Text>}
      </View>
      <View style={styles.stepper}>
        <Stepper
          lessLabel={name + ': less'}
          moreLabel={name + ': more'}
          atStart={value <= 1}
          atEnd={value >= highest}
          less={() => change(nextNumber(value, -1, highest))}
          more={() => change(nextNumber(value, 1, highest))}
        >
          {`${value} ${perText(number)}`}
        </Stepper>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12, rowGap: 6, marginTop: 12 },
  words: { flexGrow: 1, flexShrink: 1, flexBasis: 100 },
  stepper: { width: 184 },
})
