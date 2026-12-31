import { useState } from 'react'
import { Button } from '@/components/buttons'
import { Form, Message } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { allowText, forgotText, lostText } from '@/domain/moving.js'
import { can, firstName } from '@/domain/people.js'
import { useTask } from '@/lib/useTask'
import { useApp } from '@/state/app'
import type { Person } from '@/types'
import { Given, OwnPassword } from './Given'
import { usePerson } from './usePerson'
import { Waiting } from './Waiting'

/** Once somebody uses their account, only they can choose a password. This says how. */
function Forgotten({ person }: { person: Person }) {
  const { accounts, close, setToast } = useApp()
  const { busy, message, run } = useTask()
  const { verified, moving, email } = person
  const unconfirmed = verified === false
  const mayAllow = unconfirmed && !moving && can(accounts.me, person, 'address')
  const allow = () =>
    run(async () => {
      await accounts.setAddress(person, email)
      setToast({ message: `This waits for a yes from ${firstName(person.name)}.` })
      close()
    })
  return (
    <Sheet
      title="Forgotten password"
      footer={
        <>
          <Message>{message}</Message>
          <Button tone="primary" size="large" disabled={busy} onPress={mayAllow ? allow : () => close()}>
            {busy ? 'Saving' : mayAllow ? 'Let codes go there' : 'Done'}
          </Button>
        </>
      }
    >
      <Form>
        <Text color="muted">{forgotText(person)}</Text>
        {moving && <Waiting person={{ ...person, moving }} />}
        {!unconfirmed && !moving && <Text color="muted">{lostText(person)}</Text>}
        {mayAllow && <Text color="muted">{allowText(person)}</Text>}
      </Form>
    </Sheet>
  )
}

export function PersonPassword({ id }: { id: string }) {
  const person = usePerson(id)
  // Whoever signs in for the first time while this is open must not turn a new password into something else.
  const [isNew] = useState(!!person.invited)
  return isNew ? <NewPassword person={person} /> : <Forgotten person={person} />
}

function NewPassword({ person }: { person: Person }) {
  const { accounts } = useApp()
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
          The first password stops working. {name} chooses their own when they sign in with the new one. From then on
          nobody else can change it.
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
