import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Button, TextButton } from '@/components/buttons'
import { Field, Form, LongInput, Message } from '@/components/fields'
import { Text } from '@/components/Text'
import {
  backupName,
  leaveName,
  longestReview,
  pausedActions,
  pausedCalm,
  pausedWhy,
  reviewAsked,
  reviewHint,
  reviewName,
  reviewSent,
  type Paused,
} from '@/domain/stopped.js'
import { request } from '@/lib/api'
import { shareBackup } from '@/lib/backup'
import { useTask } from '@/lib/useTask'
import { several } from '@/state/account'
import { lock } from '@/state/lock'
import { useColors } from '@/theme/ThemeProvider'
import { PasswordInput } from './PasswordInput'
import { Back, orStartOver, type StepProps } from './signInForms'

/** Nobody is signed in, so the ticket says who it is. After half an hour the password is needed once more. */
function usePaused({ progress, go }: StepProps) {
  // While the page leaves, the next step may have taken this away already.
  const [stopped] = useState(progress.stopped!)
  const actions = pausedActions(request, stopped.ticket)
  return { stopped, actions, ask: (task: () => Promise<unknown>) => orStartOver(go, task) }
}

/** The account is suspended. It says why, and what somebody can still do. */
export function PausedPage(props: StepProps) {
  const { go, progress } = props
  const { stopped, actions, ask } = usePaused(props)
  const { raised } = useColors()
  const { busy, message, run } = useTask()
  const save = () =>
    run(() =>
      ask(async () => {
        const { ledger, saved } = (await actions.backup()).data
        try {
          await lock.outside(() => shareBackup(ledger, saved))
        } catch {
          throw new Error('The file could not be kept. Check that your phone has free space, then try again.')
        }
      })
    )
  return (
    <Form gap={14}>
      <View style={[styles.why, { backgroundColor: raised }]}>
        <Text>{pausedWhy(stopped)}</Text>
      </View>
      {!!stopped.review && <Text color="muted">{reviewAsked(stopped.review)}</Text>}
      <Text color="muted">{pausedCalm}</Text>
      <Message>{message}</Message>
      {!message && <Message tone="good">{progress.told}</Message>}
      {stopped.entries && (
        <Button tone="primary" size="large" icon="download" disabled={busy} onPress={save}>
          {busy ? 'Saving' : backupName}
        </Button>
      )}
      <View>
        {!stopped.review && (
          <TextButton style={styles.centred} onPress={() => go('review', { told: '' })}>
            {reviewName}
          </TextButton>
        )}
        <TextButton style={styles.centred} onPress={() => go('leave', { told: '' })}>
          {leaveName}
        </TextButton>
        <Back go={go} />
      </View>
    </Form>
  )
}

const BackToPaused = ({ go }: Pick<StepProps, 'go'>) => (
  <TextButton style={styles.centred} onPress={() => go('paused')}>
    Back
  </TextButton>
)

/** One message to the super admin. */
export function PausedReview(props: StepProps) {
  const { go } = props
  const { stopped, actions, ask } = usePaused(props)
  const [text, setText] = useState('')
  const { busy, message, setMessage, run } = useTask()
  function submit() {
    const review = text.trim()
    if (!review) return setMessage('Enter your message.')
    run(() =>
      ask(async () => {
        await actions.review(review)
        const next: Paused = { ...stopped, review }
        go('paused', { stopped: next, told: reviewSent })
      })
    )
  }
  return (
    <Form gap={14}>
      <Field label="Message" hint={reviewHint}>
        <LongInput
          label="Message"
          autoFocus
          maxLength={longestReview}
          value={text}
          change={(typed) => {
            setText(typed)
            setMessage('')
          }}
        />
      </Field>
      <Message>{message}</Message>
      <Button tone="primary" size="large" disabled={busy} onPress={submit}>
        {busy ? 'Sending' : 'Send'}
      </Button>
      <BackToPaused go={go} />
    </Form>
  )
}

/** Deleting the account, which is always possible. */
export function PausedLeave(props: StepProps) {
  const { go, progress } = props
  const { actions, ask } = usePaused(props)
  const [password, setPassword] = useState('')
  const { busy, message, setMessage, run } = useTask()
  function submit() {
    if (!password) return setMessage('Enter your password.')
    run(() =>
      ask(async () => {
        const erasedOn = await actions.leave(password)
        several.gone(progress.email, erasedOn)
        go('login', { told: '' })
      })
    )
  }
  return (
    <Form gap={14}>
      <Field label="Password">
        <PasswordInput
          label="Password"
          value={password}
          change={(text) => {
            setPassword(text)
            setMessage('')
          }}
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={submit}
        />
      </Field>
      <Message>{message}</Message>
      <Button tone="danger" size="large" disabled={busy} onPress={submit}>
        {busy ? 'Deleting' : leaveName}
      </Button>
      <BackToPaused go={go} />
    </Form>
  )
}

const styles = StyleSheet.create({
  why: { paddingVertical: 16, paddingHorizontal: 18, borderRadius: 18 },
  centred: { alignSelf: 'center', minHeight: 44 },
})
