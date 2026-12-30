import { useEffect, useEffectEvent, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Button } from '@/components/buttons'
import { Note } from '@/components/cards'
import { Form, Message } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { codesLeft, codesText } from '@/domain/recoveryCodes.js'
import { useTask } from '@/lib/useTask'
import { useApp } from '@/state/app'
import { useColors } from '@/theme/ThemeProvider'
import { fonts } from '@/theme/type'
import { CopyButton } from './CopyButton'

/** Ten codes for paper. The server only keeps a scrambled form of them, so this is the one time they show. */
export function RecoveryCodes() {
  const { accounts, today, close } = useApp()
  const { recoveryCodes, me } = accounts
  const { raised, muted } = useColors()
  const [left, setLeft] = useState<number | null>(null)
  const [codes, setCodes] = useState<string[] | null>(null)
  const { busy, message, setMessage, run } = useTask()
  // Once, when the sheet opens.
  const count = useEffectEvent(() => recoveryCodes.left())
  useEffect(() => {
    let here = true
    count().then(
      (found) => here && setLeft(found),
      (error: Error) => here && setMessage(error.message)
    )
    return () => void (here = false)
  }, [setMessage])
  const make = () => run(async () => setCodes(await recoveryCodes.make()))

  if (codes)
    return (
      <Sheet
        title="Recovery codes"
        footer={
          <Button tone="primary" size="large" onPress={() => close()}>
            I have them on paper
          </Button>
        }
      >
        <Form>
          <Text color="muted">Write them down now. They are shown only this once.</Text>
          <View style={[styles.codes, { backgroundColor: raised }]}>
            {codes.map((code, i) => (
              <View key={code} style={styles.code}>
                <Text style={[styles.number, { color: muted }]}>{String(i + 1)}</Text>
                <Text selectable style={styles.letters}>
                  {code}
                </Text>
              </View>
            ))}
          </View>
          <CopyButton text={codesText(codes, me.email, today)}>Copy</CopyButton>
          <Note icon="shield">
            On the website you can save them as a file to print. Whoever has one still needs your password.
          </Note>
        </Form>
      </Sheet>
    )
  return (
    <Sheet
      title="Recovery codes"
      footer={
        <>
          <Message>{message}</Message>
          <Button tone="primary" size="large" disabled={busy || left === null} onPress={make}>
            {busy ? 'Making them' : left ? 'Make ten new codes' : 'Make ten codes'}
          </Button>
        </>
      }
    >
      <Form>
        <Text color="muted">
          When signing in asks for a code and no email comes, one of these opens your account. Each works once, and only
          together with your password.
        </Text>
        {left !== null && <Text kind="name">{codesLeft(left)}</Text>}
        {!!left && <Text kind="sub">The ones you have now stop working when you make new ones.</Text>}
      </Form>
    </Sheet>
  )
}

const styles = StyleSheet.create({
  codes: { gap: 10, paddingVertical: 16, paddingHorizontal: 12, borderRadius: 22 },
  code: { flexDirection: 'row', gap: 10, alignItems: 'baseline' },
  number: { width: 20, textAlign: 'right' },
  letters: { flex: 1, fontFamily: fonts.strong, fontSize: 16 },
})
