import { useState } from 'react'
import { Button } from '@/components/buttons'
import { Form, Message } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { moveHint } from '@/domain/moving.js'
import { can, firstName, personProblem, showMobile } from '@/domain/people.js'
import { useTask } from '@/lib/useTask'
import { useApp } from '@/state/app'
import { PersonFields } from './PersonFields'
import { usePerson } from './usePerson'

export function PersonDetails({ id }: { id: string }) {
  const { accounts, close, setToast } = useApp()
  const person = usePerson(id)
  const [draft, setDraft] = useState({ name: person.name, email: person.email, phone: showMobile(person.phone) })
  const { busy, message, setMessage, run } = useTask()
  const mayMove = can(accounts.me, person, 'email')
  function submit() {
    const others = accounts.people.filter((item) => item.id !== id)
    const problem = personProblem(draft, others)
    if (problem) return setMessage(problem)
    const { name, phone, email } = draft
    run(async () => {
      const { moving } = (await accounts.update(person, { name, phone, ...(mayMove ? { email } : {}) })).person
      setToast({
        message:
          moving && moving.email !== person.moving?.email
            ? `Saved. The new address waits for a yes from ${firstName(name)}.`
            : `${firstName(name)}’s details are saved.`,
      })
      close()
    })
  }
  return (
    <Sheet
      title="Details"
      footer={
        <>
          <Message>{message}</Message>
          <Button tone="primary" size="large" disabled={busy} onPress={submit}>
            {busy ? 'Saving' : 'Save'}
          </Button>
        </>
      }
    >
      <Form>
        <PersonFields
          value={draft}
          fixedEmail={!mayMove}
          change={(patch) => {
            setDraft((old) => ({ ...old, ...patch }))
            setMessage('')
          }}
          hints={{
            email: mayMove ? moveHint(person) : 'Only the super admin can change it.',
            phone: 'You can leave it empty.',
          }}
        />
      </Form>
    </Sheet>
  )
}
