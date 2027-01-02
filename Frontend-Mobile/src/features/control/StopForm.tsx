import { useState } from 'react'
import { StyleSheet } from 'react-native'
import { Button, Chip, Chips } from '@/components/buttons'
import { Note } from '@/components/cards'
import { Segments } from '@/components/controls'
import { Field, Form, LongInput, Message } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { firstName } from '@/domain/people.js'
import { lockHint, longestWords, stopChoices, stopNotes, stoppedToast, type Stop } from '@/domain/stopped.js'
import { usePerson } from '@/features/profile/usePerson'
import { useTask } from '@/lib/useTask'
import { useApp } from '@/state/app'

const names = ['Suspend', 'Lock'] as const

/** Keeps somebody out for a while. For one who is suspended already it changes the day and the reason. */
export function StopForm({ id }: { id: string }) {
  const { accounts, today, close, setToast } = useApp()
  const person = usePerson(id)
  const [before] = useState(person.stopped)
  const choices = stopChoices(today)
  const [chosen, choose] = useState<(typeof names)[number]>('Suspend')
  const [until, setUntil] = useState(before ? before.until : choices[1].until)
  const [words, setWords] = useState(before?.words ?? '')
  const { busy, message, run } = useTask()
  const name = firstName(person.name)
  const isLock = chosen === 'Lock'
  const kind = isLock ? 'locked' : 'suspended'
  const hint = isLock && lockHint(person)
  // The day that was chosen before may be none of these.
  const days = choices.some((choice) => choice.until === until)
    ? choices
    : [{ name: 'As it is', until: before?.until }, ...choices]
  const submit = () =>
    run(async () => {
      const stop: Stop = isLock
        ? { kind: 'locked' }
        : { kind: 'suspended', words: words.trim(), ...(until ? { until } : {}) }
      await accounts.stop(person, stop)
      setToast({ message: stoppedToast(person.name, stop) })
      close()
    })
  return (
    <Sheet
      title="Suspend or lock"
      footer={
        <>
          <Message>{message}</Message>
          <Button tone="primary" size="large" icon={isLock ? 'lock' : 'pause'} disabled={busy} onPress={submit}>
            {busy ? 'Saving' : before?.kind === kind ? 'Save' : `${chosen} ${isLock ? 'the account of ' : ''}${name}`}
          </Button>
        </>
      }
    >
      <Form>
        <Segments label="What to do" values={names} value={chosen} select={choose} />
        <Text kind="sub">{stopNotes(person.name)[kind]}</Text>
        {!isLock && (
          <>
            <Field label="For how long">
              <Chips style={styles.chips}>
                {days.map((choice) => (
                  <Chip key={choice.name} on={choice.until === until} onPress={() => setUntil(choice.until)}>
                    {choice.name}
                  </Chip>
                ))}
              </Chips>
            </Field>
            <Field label="What they read" hint="Say why, in friendly words. You can leave it empty.">
              <LongInput label="What they read" maxLength={longestWords} value={words} change={setWords} />
            </Field>
          </>
        )}
        {!!hint && <Note icon="info">{hint}</Note>}
      </Form>
    </Sheet>
  )
}

const styles = StyleSheet.create({ chips: { flexWrap: 'wrap' } })
