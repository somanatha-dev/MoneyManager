import { useEffect, useState } from 'react'
import { Button } from '@/components/buttons'
import { Field, Form, Message } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { useTask } from '@/lib/useTask'
import { useApp } from '@/state/app'
import { PasswordInput } from './PasswordInput'

/** Asks for the password again before something important. Closing it says no. */
export function ConfirmMe({ done }: { done: (sure: boolean) => void }) {
  const { accounts, close } = useApp()
  const [password, setPassword] = useState('')
  const { busy, message, setMessage, run } = useTask()
  useEffect(() => () => done(false), [done])
  const submit = () =>
    run(async () => {
      if (!password) throw new Error('Enter your password.')
      await accounts.signIn(accounts.me.email, password)
      done(true)
      close()
    })
  return (
    <Sheet
      title="Confirm it’s you"
      footer={
        <>
          <Message>{message}</Message>
          <Button tone="primary" size="large" disabled={busy} onPress={submit}>
            {busy ? 'Checking' : 'Continue'}
          </Button>
        </>
      }
    >
      <Form>
        <Text color="muted">It has been a while since you signed in, and this needs your password.</Text>
        <Field label="Password">
          <PasswordInput
            label="Password"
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
      </Form>
    </Sheet>
  )
}
