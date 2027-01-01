import { useState } from 'react'
import { Button } from '@/components/buttons'
import { Field, Form, Input, Message } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { withPassword } from '@/domain/account.js'
import { apartAction, apartNote, apartProblem } from '@/domain/control.js'
import { aliasHint } from '@/domain/several.js'
import { PasswordInput } from '@/features/profile/PasswordInput'
import { useTask } from '@/lib/useTask'
import { several } from '@/state/account'
import { useApp } from '@/state/app'

/** Gives the money of the super admin an account of its own. Afterwards both are on this phone. */
export function SeparateSheet() {
  const { accounts, askPassword } = useApp()
  const { me } = accounts
  const [draft, setDraft] = useState({ name: me.name, email: '', password: '' })
  const { busy, message, setMessage, run } = useTask()
  const change = (patch: Partial<typeof draft>) => {
    setDraft((old) => ({ ...old, ...patch }))
    setMessage('')
  }
  function submit() {
    const problem = apartProblem(draft, me)
    if (problem) return setMessage(problem)
    const input = { ...draft, name: draft.name.trim(), email: draft.email.trim().toLowerCase() }
    run(() => withPassword(() => several.separate(input), askPassword))
  }
  return (
    <Sheet
      title="Your own account"
      footer={
        <>
          <Message>{message}</Message>
          <Button tone="primary" size="large" disabled={busy} onPress={submit}>
            {busy ? 'Creating' : apartAction}
          </Button>
        </>
      }
    >
      <Form>
        <Text color="muted">{apartNote(me.email)}</Text>
        <Field label="Name">
          <Input label="Name" value={draft.name} maxLength={60} change={(name) => change({ name })} />
        </Field>
        <Field label="Email for your own account" hint={aliasHint(me.email, 'money')}>
          <Input
            label="Email for your own account"
            value={draft.email}
            placeholder="name@example.com"
            inputMode="email"
            autoCapitalize="none"
            autoComplete="off"
            change={(email) => change({ email })}
          />
        </Field>
        <Field label="Password for it" hint="At least eight characters, and not the one of the super admin.">
          <PasswordInput
            label="Password for it"
            value={draft.password}
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="go"
            onSubmitEditing={submit}
            change={(password) => change({ password })}
          />
        </Field>
      </Form>
    </Sheet>
  )
}
