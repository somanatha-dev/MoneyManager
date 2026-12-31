import { StyleSheet, View } from 'react-native'
import { Button, Buttons } from '@/components/buttons'
import { Card, CardHead, Empty, Note } from '@/components/cards'
import { Form, Message } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { answered, askNote, askShort, askText, askTitle } from '@/domain/moving.js'
import { useTask } from '@/lib/useTask'
import { useApp } from '@/state/app'
import { useColors } from '@/theme/ThemeProvider'
import { fonts } from '@/theme/type'

/** On Home, for as long as there is no answer. The super admin entered another email address for this account. */
export function AddressCard() {
  const { accounts, open } = useApp()
  const { me } = accounts
  const { moving } = me
  if (!moving) return null
  return (
    <Card style={styles.card}>
      <CardHead title={askTitle({ ...me, moving })} />
      <View>
        <Text style={styles.address}>{moving.email}</Text>
        <Text kind="sub">{askShort}</Text>
      </View>
      <Button tone="primary" size="large" onPress={() => open('newAddress')}>
        Answer
      </Button>
    </Card>
  )
}

/** Its owner says whether it is theirs. */
export function NewAddress() {
  const { accounts, close, setToast } = useApp()
  const { raised } = useColors()
  const { me } = accounts
  const { moving } = me
  const { busy, message, run } = useTask()
  const title = 'Your email address'
  if (!moving)
    return (
      <Sheet title={title}>
        <Empty icon="check">This is settled.</Empty>
      </Sheet>
    )
  const [who, what] = askText({ ...me, moving })
  const answer = (agree: boolean) => () =>
    run(async () => {
      await accounts.address.answer(agree)
      setToast({ message: answered(agree) })
      close()
    })
  return (
    <Sheet
      title={title}
      footer={
        <>
          <Message>{message}</Message>
          <Buttons>
            <Button grow size="large" disabled={busy} onPress={answer(false)}>
              No, stop it
            </Button>
            <Button grow tone="primary" size="large" disabled={busy} onPress={answer(true)}>
              Yes, it’s mine
            </Button>
          </Buttons>
        </>
      }
    >
      <Form>
        <Text color="muted">{who}</Text>
        <View style={[styles.box, { backgroundColor: raised }]}>
          <Text kind="sub">Email</Text>
          <Text selectable style={styles.address}>
            {moving.email}
          </Text>
        </View>
        <Text color="muted">{what}</Text>
        <Note icon="info">{askNote}</Note>
      </Form>
    </Sheet>
  )
}

const styles = StyleSheet.create({
  card: { gap: 14 },
  box: { gap: 2, paddingVertical: 16, paddingHorizontal: 18, borderRadius: 22 },
  address: { fontFamily: fonts.strong, fontSize: 18, lineHeight: 25 },
})
