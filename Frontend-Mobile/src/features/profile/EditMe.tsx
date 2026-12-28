import { useState } from 'react'
import { Button } from '@/components/buttons'
import { RowItem, Tile } from '@/components/cards'
import { Field, Form, Input, Message } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { validEmail } from '@/domain/people.js'
import { useTask } from '@/lib/useTask'
import { useApp } from '@/state/app'
import type { Me } from '@/types'

export function EditMe() {
  const { accounts, close, open, setToast } = useApp()
  const [draft, setDraft] = useState<Me>(accounts.me)
  const { busy, message, setMessage, run } = useTask()
  const change = (patch: Partial<Me>) => {
    setDraft((old) => ({ ...old, ...patch }))
    setMessage('')
  }
  function submit() {
    if (!draft.name.trim()) return setMessage('Enter your name.')
    if (!validEmail(draft.email)) return setMessage('Enter an email like name@example.com.')
    run(async () => {
      await accounts.edit({ ...draft, name: draft.name.trim(), email: draft.email.trim(), phone: draft.phone.trim() })
      setToast({ message: 'Your details are saved.' })
      close()
    })
  }
  return (
    <Sheet
      title="Your details"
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
        <Field label="Name">
          <Input
            label="Name"
            value={draft.name}
            maxLength={60}
            autoCapitalize="words"
            autoComplete="name"
            returnKeyType="done"
            change={(name) => change({ name })}
          />
        </Field>
        <Field label="Email" hint={accounts.real ? 'You can change your email on the website.' : undefined}>
          <Input
            label="Email"
            value={draft.email}
            editable={!accounts.real}
            maxLength={120}
            inputMode="email"
            autoCapitalize="none"
            autoComplete="email"
            returnKeyType="done"
            change={(email) => change({ email })}
          />
        </Field>
        <Field label="Phone">
          <Input
            label="Phone"
            value={draft.phone}
            maxLength={20}
            inputMode="tel"
            autoComplete="tel"
            change={(phone) => change({ phone })}
          />
        </Field>
        <RowItem
          first
          lead={<Tile icon="calendar" />}
          title="Change payday or salary"
          arrow
          onPress={() => open('salary')}
        />
      </Form>
    </Sheet>
  )
}
