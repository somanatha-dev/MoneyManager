import { StyleSheet, View } from 'react-native'
import { Button } from '@/components/buttons'
import { Message } from '@/components/fields'
import { Text } from '@/components/Text'
import { waitingText, waitingTitle } from '@/domain/moving.js'
import { can, firstName } from '@/domain/people.js'
import { useTask } from '@/lib/useTask'
import { useApp } from '@/state/app'
import { useColors } from '@/theme/ThemeProvider'
import { fonts } from '@/theme/type'
import type { Moving, Person } from '@/types'

/** A new address that its owner has not answered yet. */
export function Waiting({ person }: { person: Person & { moving: Moving } }) {
  const { accounts, setToast } = useApp()
  const { raised, sheet } = useColors()
  const { busy, message, run } = useTask()
  const takeBack = () =>
    run(async () => {
      await accounts.keepAddress(person)
      setToast({ message: `${firstName(person.name)}’s address stays ${person.email}.` })
    })
  return (
    <View style={[styles.waits, { backgroundColor: raised }]}>
      <Text kind="sub">{waitingTitle(person)}</Text>
      <Text selectable style={styles.address}>
        {person.moving.email}
      </Text>
      <Text kind="sub">{waitingText(person)}</Text>
      <Message>{message}</Message>
      {can(accounts.me, person, 'keepAddress') && (
        <View style={styles.back}>
          <Button size="small" disabled={busy} style={{ backgroundColor: sheet }} onPress={takeBack}>
            Take back
          </Button>
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  waits: { gap: 2, paddingVertical: 16, paddingHorizontal: 18, borderRadius: 22 },
  address: { fontFamily: fonts.strong, fontSize: 18, lineHeight: 25 },
  back: { flexDirection: 'row', marginTop: 10 },
})
