import { useEffect, useEffectEvent, useState } from 'react'
import { AppState as Phone, StyleSheet, View } from 'react-native'
import { Button, TextButton } from '@/components/buttons'
import { Field, Form, Message } from '@/components/fields'
import { Shake } from '@/components/Shake'
import { Text } from '@/components/Text'
import { PasswordInput } from '@/features/profile/PasswordInput'
import { useTask } from '@/lib/useTask'
import { useApp } from '@/state/app'
import { lock, mostWrong, pinLength, useLock } from '@/state/lock'
import { useColors } from '@/theme/ThemeProvider'
import { AbovePad, Dots, Pad } from './Pad'

/** Seconds until the next try, counting down. */
function useWait(wrong: number) {
  const [seconds, setSeconds] = useState(() => Math.ceil(lock.wait() / 1000))
  useEffect(() => {
    const tick = () => setSeconds(Math.ceil(lock.wait() / 1000))
    tick()
    const timer = setInterval(tick, 500)
    return () => clearInterval(timer)
  }, [wrong])
  return seconds
}
const inWords = (seconds: number) =>
  seconds > 90 ? Math.ceil(seconds / 60) + ' minutes' : seconds === 1 ? '1 second' : seconds + ' seconds'

type EnterProps = {
  /** It was right. `reset` says that the lock is gone, because somebody had forgotten its password. */
  done: (reset?: boolean) => void
  /** Why it is asked, for the window of the finger. */
  why: string
  /** Height of everything around this. */
  around: number
  /** On a sheet, where nothing else stands beside the keys. */
  onSheet?: boolean
}

/** Asks for the app password, or the finger. Used by the lock page, and before the lock can be changed. */
export function EnterLock({ done, why, around, onSheet }: EnterProps) {
  const { accounts } = useApp()
  const { mine } = useLock(accounts.me.id)
  const { muted, warn } = useColors()
  const [words, setWords] = useState('')
  const [checking, setChecking] = useState(false)
  const [problem, setProblem] = useState({ text: '', count: 0 })
  const [forgotten, setForgotten] = useState(false)
  const [noFinger, setNoFinger] = useState(false)
  const seconds = useWait(mine?.wrong ?? 0)
  const blocked = lock.isBlocked()
  const withFinger = !!mine?.finger && !noFinger
  const isPin = mine?.kind !== 'text'

  const fail = (text: string) => setProblem(({ count }) => ({ text, count: count + 1 }))
  async function check(typed: string) {
    if (checking) return
    setChecking(true)
    const right = await lock.check(typed).catch(() => false)
    setChecking(false)
    if (right) return done()
    setWords('')
    fail('That was not right. Try again.')
  }
  async function byFinger() {
    const answer = await lock.finger(why)
    if (answer === 'yes') return done()
    if (answer === 'no') return
    setNoFinger(true)
    fail('Your finger does not work right now. Use the password.')
  }
  // It asks for the finger by itself once. Whoever cancels that wants to type.
  const askFinger = useEffectEvent(() => withFinger && void byFinger())
  useEffect(() => {
    let asked = false
    const ask = () => {
      // The phone shows its window only for the app in front. While it is still coming there, this waits.
      if (asked || Phone.currentState !== 'active') return
      asked = true
      askFinger()
    }
    const timer = setTimeout(ask, 350)
    const listener = Phone.addEventListener('change', () => setTimeout(ask, 350))
    return () => {
      asked = true
      clearTimeout(timer)
      listener.remove()
    }
  }, [])

  if (forgotten) return <Forgotten done={() => done(true)} back={() => setForgotten(false)} />
  const hint = isPin
    ? `${withFinger ? 'Your finger, or your' : 'Your'} ${pinLength} digits`
    : 'It opens the app on this phone'
  const told = blocked
    ? `That was wrong ${mostWrong} times. ${withFinger ? 'Use your finger, or the' : 'Use the'} password you sign in with.`
    : seconds
      ? `Too many wrong tries. Wait ${inWords(seconds)}.`
      : problem.text
  const top = (
    <>
      <Shake when={problem.count}>
        {isPin ? (
          <Dots count={words.length} />
        ) : (
          <Field label="App password">
            <PasswordInput
              label="App password"
              value={words}
              change={(text) => {
                setWords(text)
                setProblem({ ...problem, text: '' })
              }}
              editable={!blocked && !seconds}
              autoComplete="off"
              returnKeyType="go"
              onSubmitEditing={() => words && void check(words)}
            />
          </Field>
        )}
      </Shake>
      <Text kind="sub" center accessibilityLiveRegion="polite" style={[styles.told, { color: told ? warn : muted }]}>
        {told || hint}
      </Text>
    </>
  )
  const forgot = (
    <TextButton style={styles.centred} onPress={() => setForgotten(true)}>
      {blocked ? 'Use the password you sign in with' : 'Forgot it?'}
    </TextButton>
  )
  if (!isPin)
    return (
      <View style={styles.all}>
        {top}
        <Button
          tone="primary"
          size="large"
          disabled={!words || blocked || seconds > 0 || checking}
          onPress={() => void check(words)}
        >
          {checking ? 'Checking' : 'Open'}
        </Button>
        {withFinger && (
          <TextButton icon="finger" style={styles.centred} onPress={() => void byFinger()}>
            Use your finger
          </TextButton>
        )}
        {forgot}
      </View>
    )
  const pad = (
    <Pad
      digits={words}
      disabled={blocked || seconds > 0 || checking}
      around={around}
      onFinger={withFinger ? () => void byFinger() : undefined}
      change={(digits) => {
        setWords(digits)
        if (problem.text) setProblem({ ...problem, text: '' })
        if (digits.length === pinLength) void check(digits)
      }}
    />
  )
  if (onSheet)
    return (
      <AbovePad top={top} below={forgot}>
        {pad}
      </AbovePad>
    )
  return (
    <View style={styles.all}>
      {top}
      {pad}
      {forgot}
    </View>
  )
}

/** The password for signing in opens the app as well, and takes the lock away. Nothing on this phone is lost. */
function Forgotten({ done, back }: { done: () => void; back: () => void }) {
  const { accounts } = useApp()
  const [password, setPassword] = useState('')
  const { busy, message, setMessage, run } = useTask()
  const submit = () =>
    run(async () => {
      if (!password) throw new Error('Enter the password you sign in with.')
      await accounts.signIn(accounts.me.email, password)
      lock.turnOff()
      done()
    })
  return (
    <View style={styles.all}>
      <Form gap={14}>
        <Text color="muted">
          Enter the password you sign in with. It opens the app and switches the lock off. Then you can choose a new
          one.
        </Text>
        <Field label={'Password of ' + accounts.me.email}>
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
        <Message>{message}</Message>
        <Button tone="primary" size="large" disabled={busy} onPress={submit}>
          {busy ? 'Checking' : 'Open the app'}
        </Button>
        <TextButton style={styles.centred} onPress={back}>
          Back
        </TextButton>
      </Form>
    </View>
  )
}

const styles = StyleSheet.create({
  all: { width: '100%', maxWidth: 420, alignSelf: 'center', gap: 12 },
  told: { minHeight: 40 },
  centred: { alignSelf: 'center' },
})
