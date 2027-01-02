import { StyleSheet, View } from 'react-native'
import { Button } from '@/components/buttons'
import { Message } from '@/components/fields'
import { Text } from '@/components/Text'
import { stoppedTitle } from '@/domain/people.js'
import { liftWords, reviewLine, stoppedText, stoppedToast } from '@/domain/stopped.js'
import { useTask } from '@/lib/useTask'
import { useApp } from '@/state/app'
import { useColors } from '@/theme/ThemeProvider'
import { fonts } from '@/theme/type'
import type { Person, Stopped as Why } from '@/types'

/** Somebody who cannot use the account for a while, and what they wrote about it. */
export function Stopped({ person }: { person: Person & { stopped: Why } }) {
  const { accounts, open, setToast } = useApp()
  const { raised, sheet } = useColors()
  const { busy, message, run } = useTask()
  const { stopped, name, id } = person
  const { review } = stopped
  const lift = () =>
    run(async () => {
      await accounts.lift(person)
      setToast({ message: stoppedToast(name, {}) })
    })
  return (
    <View style={[styles.box, { backgroundColor: raised }]}>
      <Text style={styles.title}>{stoppedTitle(stopped)}</Text>
      <Text kind="sub">{stoppedText(stopped, name)}</Text>
      {review && (
        <View style={[styles.review, { backgroundColor: sheet }]}>
          <Text kind="sub">{reviewLine({ name, stopped: { ...stopped, review } })}</Text>
          <Text selectable>{review.text}</Text>
        </View>
      )}
      <Message>{message}</Message>
      <View style={styles.buttons}>
        <Button size="small" disabled={busy} style={{ backgroundColor: sheet }} onPress={lift}>
          {liftWords[stopped.kind]}
        </Button>
        {stopped.kind === 'suspended' && (
          <Button size="small" style={{ backgroundColor: sheet }} onPress={() => open('stopPerson', { id })}>
            Change
          </Button>
        )}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  box: { gap: 2, paddingVertical: 16, paddingHorizontal: 18, borderRadius: 22 },
  title: { fontFamily: fonts.strong, fontSize: 18, lineHeight: 25 },
  review: { gap: 2, marginTop: 10, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16 },
  buttons: { flexDirection: 'row', gap: 8, marginTop: 10 },
})
