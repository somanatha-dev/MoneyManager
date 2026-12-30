import { StyleSheet, View } from 'react-native'
import { Button, Buttons } from '@/components/buttons'
import { Text } from '@/components/Text'
import { InsetColors, useColors } from '@/theme/ThemeProvider'

type SureProps = {
  text: string
  /** On the button, before and while it happens. */
  words: [string, string]
  busy: boolean
  no: () => void
  yes: () => void
}

/** Asks once more, because it cannot be taken back. */
export function Sure({ text, words, busy, no, yes }: SureProps) {
  const { raised } = useColors()
  return (
    <View style={[styles.sure, { backgroundColor: raised }]}>
      <InsetColors>
        <Text>{text}</Text>
        <Buttons>
          <Button grow size="small" onPress={no}>
            Keep it
          </Button>
          <Button grow size="small" tone="danger" disabled={busy} onPress={yes}>
            {words[busy ? 1 : 0]}
          </Button>
        </Buttons>
      </InsetColors>
    </View>
  )
}

const styles = StyleSheet.create({ sure: { gap: 12, marginBottom: 10, padding: 16, borderRadius: 20 } })
