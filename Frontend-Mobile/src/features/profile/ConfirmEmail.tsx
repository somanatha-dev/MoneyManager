import { useState } from 'react'
import { Button } from '@/components/buttons'
import { Field, Form, Message } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { useTask } from '@/lib/useTask'
import { useApp } from '@/state/app'
import { PasswordInput } from './PasswordInput'

/** Proves that the address in the account is really theirs, with a link that is sent to it. */
export function ConfirmEmail() {
  const { accounts, close } = useApp()
  const { email } = accounts.me
  const [password, setPassword] = useState('')
  const [sent, setSent] = useState(false)
  const { busy, message, setMessage, run } = useTask()
  const submit = () =>
    run(async () => {
      if (!password) throw new Error('Enter your password.')
      await accounts.confirmEmail(password)
      setSent(true)
    })
  return (
    <Sheet
      title="Confirm your email"
      footer={
        <>
          <Message>{message}</Message>
          <Button tone="primary" size="large" disabled={busy} onPress={sent ? () => close() : submit}>
            {sent ? 'Done' : busy ? 'Sending' : 'Send the link'}
          </Button>
        </>
      }
    >
      <Form>
        <Text color="muted" accessibilityLiveRegion="polite">
          {sent
            ? `The link is on its way to ${email}. Open it within 20 minutes, and look into the spam folder too.`
            : `We send a link to ${email}. Once you have opened it, a code can go there if you ever forget your password.`}
        </Text>
        {!sent && (
          <Field label="Current password">
            <PasswordInput
              label="Current password"
              autoFocus
              value={password}
              autoComplete="current-password"
              textContentType="password"
              returnKeyType="go"
              onSubmitEditing={submit}
              change={(text) => {
                setPassword(text)
                setMessage('')
              }}
            />
          </Field>
        )}
      </Form>
    </Sheet>
  )
}
