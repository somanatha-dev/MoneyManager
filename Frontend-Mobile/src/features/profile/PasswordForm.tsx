import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Button } from '@/components/buttons'
import { Note } from '@/components/cards'
import { Field, Form, Message } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { useTask } from '@/lib/useTask'
import { useApp } from '@/state/app'
import { useColors } from '@/theme/ThemeProvider'
import { PasswordInput } from './PasswordInput'

const names = ['Too short', 'Good. Longer is stronger.', 'Strong', 'Very strong']
const strength = (text: string) => (text.length < 8 ? 0 : text.length < 12 ? 1 : text.length < 16 ? 2 : 3)

export function PasswordForm() {
  const { accounts, close, setToast } = useApp()
  const { real } = accounts
  const c = useColors()
  const [current, setCurrent] = useState('')
  const [text, setText] = useState('')
  const { busy, message, setMessage, run } = useTask()
  const level = strength(text)
  const submit = () =>
    run(async () => {
      await accounts.changePassword(text, current)
      const done = 'Your password is changed. Other devices have to sign in again.'
      setToast({ message: real ? done : 'Sample only. No password was saved.' })
      close()
    })
  return (
    <Sheet
      title="Password"
      footer={
        <>
          <Message>{message}</Message>
          <Button tone="primary" size="large" disabled={!level || busy || (real && !current)} onPress={submit}>
            {busy ? 'Changing' : 'Change password'}
          </Button>
        </>
      }
    >
      <Form>
        {real && (
          <Field label="Current password">
            <PasswordInput
              label="Current password"
              autoFocus
              value={current}
              autoComplete="current-password"
              change={(value) => {
                setCurrent(value)
                setMessage('')
              }}
            />
          </Field>
        )}
        <Field label="New password">
          <PasswordInput
            label="New password"
            autoFocus={!real}
            value={text}
            autoComplete={real ? 'new-password' : 'off'}
            change={(value) => {
              setText(value)
              setMessage('')
            }}
          />
        </Field>
        <View style={styles.strength} aria-hidden>
          {names.map((name, i) => (
            <View
              key={name}
              style={[styles.part, { backgroundColor: !text || i > level ? c.raisedMore : level ? c.good : c.warn }]}
            />
          ))}
        </View>
        <Text color="muted" accessibilityLiveRegion="polite">
          {text ? names[level] : 'Use 8 letters or more.'}
        </Text>
        {!real && <Note icon="info">These accounts are a sample, so this is not saved anywhere.</Note>}
      </Form>
    </Sheet>
  )
}

const styles = StyleSheet.create({
  strength: { flexDirection: 'row', gap: 5 },
  part: { flex: 1, height: 5, borderRadius: 3 },
})
