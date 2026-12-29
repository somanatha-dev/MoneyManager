import { useState } from 'react'
import { Button } from '@/components/buttons'
import { Form, Message } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { firstName } from '@/domain/people.js'
import { useTask } from '@/lib/useTask'
import { useApp } from '@/state/app'
import { Given, OwnPassword } from './Given'
import { usePerson } from './usePerson'

export function PersonPassword({ id }: { id: string }) {
  const { accounts } = useApp()
  const person = usePerson(id)
  const name = firstName(person.name)
  const [password, setPassword] = useState<string | null>(null)
  const [given, setGiven] = useState('')
  const { busy, message, setMessage, run } = useTask()
  function submit() {
    if (password !== null && password.length < 8) return setMessage('Use at least eight characters.')
    run(async () => setGiven(await accounts.givePassword(person, password)))
  }
  if (given)
    return <Given person={person} password={given} title="New password" headline={name + ' has a new password'} />
  return (
    <Sheet
      title="New password"
      footer={
        <>
          <Message>{message}</Message>
          <Button tone="primary" size="large" disabled={busy} onPress={submit}>
            {busy ? 'Working on it' : password === null ? 'Make a new password' : 'Set this password'}
          </Button>
        </>
      }
    >
      <Form>
        <Text color="muted">
          The old password stops working and {name} is signed out everywhere. {name} chooses their own password when
          they sign in with the new one.
        </Text>
        <OwnPassword
          value={password}
          change={(text) => {
            setPassword(text)
            setMessage('')
          }}
        />
      </Form>
    </Sheet>
  )
}
