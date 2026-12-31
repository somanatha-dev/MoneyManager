import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Button } from '@/components/buttons'
import { Tile } from '@/components/cards'
import { Field, Form, Message } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import type { CodeSent } from '@/domain/account.js'
import { codeNote, leavingNotes, superNote } from '@/domain/leaving.js'
import { isSuper } from '@/domain/people.js'
import { useTask } from '@/lib/useTask'
import { useApp } from '@/state/app'
import { PasswordInput } from './PasswordInput'
import { CodeForm } from './signInForms'

const title = 'Delete my account'

/** Deletes their own account. What happens then stands above the password, so that nobody is surprised. */
export function Leave() {
  const { accounts, started, open, leave } = useApp()
  const [password, setPassword] = useState('')
  /** Set once the password was right and a code is missing. `again` is when the next one can be asked for. */
  const [step, setStep] = useState<(CodeSent & { again: number }) | null>(null)
  const { busy, message, setMessage, run } = useTask()
  // Afterwards nobody is signed in, and the page for signing in opens by itself.
  async function go(code?: string) {
    const sent = await leave(password, code)
    if (sent) setStep({ ...sent, again: Date.now() + sent.wait * 1000 })
  }

  if (isSuper(accounts.me))
    return (
      <Sheet title={title}>
        <Text color="muted">{superNote}</Text>
      </Sheet>
    )
  if (step)
    return (
      <Sheet title={title}>
        <CodeForm
          hint={step.problem ? '' : codeNote(step)}
          problem={step.problem && codeNote(step)}
          again={step.again}
          forGood={title}
          check={go}
          sendAgain={() => go()}
        />
      </Sheet>
    )
  return (
    <Sheet
      title={title}
      footer={
        <>
          <Message>{message}</Message>
          <Button tone="danger" size="large" disabled={busy || !password} onPress={() => run(() => go())}>
            {busy ? 'Working on it' : title}
          </Button>
        </>
      }
    >
      <Form>
        {leavingNotes.map(({ icon, text }) => (
          <View key={icon} style={styles.note}>
            <Tile icon={icon} />
            <Text color="muted" style={styles.words}>
              {text}
            </Text>
          </View>
        ))}
        {started && (
          <Button size="large" icon="download" onPress={() => open('backup')}>
            Save a backup first
          </Button>
        )}
        <Field label="Password">
          <PasswordInput
            label="Password"
            value={password}
            autoComplete="current-password"
            textContentType="password"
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

const styles = StyleSheet.create({
  note: { flexDirection: 'row', gap: 14 },
  words: { flex: 1, minWidth: 0, paddingTop: 2 },
})
