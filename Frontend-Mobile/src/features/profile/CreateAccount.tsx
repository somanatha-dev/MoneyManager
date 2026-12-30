import { useState } from 'react'
import { Button } from '@/components/buttons'
import { Segments } from '@/components/controls'
import { Form, Message } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import type { NewPerson } from '@/domain/accounts.js'
import { firstName, personProblem, roleNotes, rolesFor } from '@/domain/people.js'
import { useTask } from '@/lib/useTask'
import { useApp } from '@/state/app'
import type { Person } from '@/types'
import { Given, OwnPassword } from './Given'
import { PersonFields } from './PersonFields'

export function CreateAccount() {
  const { accounts } = useApp()
  const choices = rolesFor(accounts.me)
  const [draft, setDraft] = useState<NewPerson>({ name: '', email: '', phone: '', role: choices[0] })
  const [password, setPassword] = useState<string | null>(null)
  const { busy, message, setMessage, run } = useTask()
  const [made, setMade] = useState<{ person: Person; password: string } | null>(null)
  const change = (patch: Partial<NewPerson>) => {
    setDraft((old) => ({ ...old, ...patch }))
    setMessage('')
  }
  function submit() {
    const problem = personProblem(draft, accounts.people, password)
    if (problem) return setMessage(problem)
    run(async () => setMade(await accounts.create({ ...draft, ...(password ? { password } : {}) })))
  }
  if (made)
    return <Given {...made} title="Account ready" headline={firstName(made.person.name) + '’s account is ready'} />
  return (
    <Sheet
      title="Create account"
      footer={
        <>
          <Message>{message}</Message>
          <Button tone="primary" size="large" disabled={busy} onPress={submit}>
            {busy ? 'Creating' : 'Create account'}
          </Button>
        </>
      }
    >
      <Form>
        <PersonFields
          autoFocus
          value={draft}
          change={change}
          hints={{
            email: 'They sign in with it, and a code goes there if they forget their password.',
            phone: 'You can leave it empty.',
          }}
        />
        {choices.length > 1 && (
          <>
            <Segments label="Role" values={choices} value={draft.role} select={(role) => change({ role })} />
            <Text color="muted">{roleNotes[draft.role]}</Text>
          </>
        )}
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
