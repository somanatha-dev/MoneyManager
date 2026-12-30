import { useEffect, useRef, useState, type ComponentProps, type ComponentRef } from 'react'
import { StyleSheet, View, type TextInput } from 'react-native'
import { Button, TextButton } from '@/components/buttons'
import { Note } from '@/components/cards'
import { Field, Form, Input, Message } from '@/components/fields'
import { Text } from '@/components/Text'
import { validEmail } from '@/domain/people.js'
import { ApiError, request } from '@/lib/api'
import { feel } from '@/lib/haptics'
import { useTask } from '@/lib/useTask'
import { useApp } from '@/state/app'
import { onThisPhone } from '@/state/store'
import { useColors } from '@/theme/ThemeProvider'
import { fonts } from '@/theme/type'
import { PasswordInput } from './PasswordInput'

/** The ways through signing in: an email and a password, or a code and a new password. */
export type Step = 'login' | 'ask' | 'check' | 'reset' | 'choose'
/** Kept from one step to the next. */
export type Progress = { email: string; by?: 'mobile' | 'email'; again?: number; token?: string }
type StepProps = { progress: Progress; go: (step: Step, change?: Partial<Progress>) => void }

/** Nobody is signed in yet, so this does not go through the account. */
const recover = (step: string, body: object) => request('/auth/recovery' + step, { method: 'POST', body })

/** Asks for a code, and says how it is sent and when the next one can be asked for. */
async function askForCode(email: string) {
  const { data } = await recover('', { email })
  return { by: data.by, again: Date.now() + data.wait * 1000 } as Partial<Progress>
}

type EmailProps = Omit<ComponentProps<typeof Input>, 'label'>
const EmailField = (props: EmailProps) => (
  <Field label="Email">
    <Input
      label="Email"
      placeholder="name@example.com"
      inputMode="email"
      autoCapitalize="none"
      autoComplete="email"
      textContentType="username"
      {...props}
    />
  </Field>
)

export function Login({ progress, go }: StepProps) {
  const { accounts } = useApp()
  const [onPhone] = useState(onThisPhone)
  const [email, setEmail] = useState(progress.email)
  const [password, setPassword] = useState('')
  const [missing, setMissing] = useState('')
  const { busy, message, setMessage, run } = useTask()
  const second = useRef<ComponentRef<typeof TextInput>>(null)

  function fail(field: string, text: string) {
    feel.problem()
    setMissing(field)
    setMessage(text)
  }
  function submit() {
    if (!validEmail(email)) return fail('email', 'Enter your full email address.')
    if (!password) return fail('password', 'Enter your password.')
    run(() => accounts.signIn(email.trim(), password))
  }
  const typed = (set: (text: string) => void) => (text: string) => {
    set(text)
    setMissing('')
    setMessage('')
  }
  return (
    <Form gap={14}>
      <EmailField
        value={email}
        change={typed(setEmail)}
        missing={missing === 'email'}
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => second.current?.focus()}
      />
      <Field label="Password">
        <PasswordInput
          ref={second}
          label="Password"
          value={password}
          change={typed(setPassword)}
          missing={missing === 'password'}
          placeholder="Your password"
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={submit}
        />
      </Field>
      <Message>{message}</Message>
      <Button tone="primary" size="large" disabled={busy} onPress={submit}>
        {busy ? 'Signing in' : 'Sign in'}
      </Button>
      <View>
        <TextButton style={styles.centred} onPress={() => go('ask', { email: email.trim() })}>
          Forgot your password?
        </TextButton>
        <Text kind="sub" center>
          New here? Ask your admin for an account.
        </Text>
      </View>
      {onPhone && (
        <Note icon="phone">
          The entries that are only on this phone are still here. Sign in, then bring them into your account under
          Profile, Backup.
        </Note>
      )}
    </Form>
  )
}

const Back = ({ go }: Pick<StepProps, 'go'>) => (
  <TextButton style={styles.centred} onPress={() => go('login')}>
    Back to sign in
  </TextButton>
)

export function AskForCode({ progress, go }: StepProps) {
  const [email, setEmail] = useState(progress.email)
  const { busy, message, setMessage, run } = useTask()
  function submit() {
    if (!validEmail(email)) return setMessage('Enter your full email address.')
    run(async () => go('check', { email: email.trim(), ...(await askForCode(email.trim())) }))
  }
  return (
    <Form gap={14}>
      <EmailField
        value={email}
        change={(text) => {
          setEmail(text)
          setMessage('')
        }}
        returnKeyType="go"
        onSubmitEditing={submit}
      />
      <Message>{message}</Message>
      <Button tone="primary" size="large" disabled={busy} onPress={submit}>
        {busy ? 'Sending' : 'Send code'}
      </Button>
      <Back go={go} />
    </Form>
  )
}

/** Seconds until `time`, counted down. */
function useSecondsUntil(time: number) {
  const left = () => Math.max(0, Math.ceil((time - Date.now()) / 1000))
  const [seconds, setSeconds] = useState(left)
  useEffect(() => {
    const tick = () => setSeconds(Math.max(0, Math.ceil((time - Date.now()) / 1000)))
    const first = setTimeout(tick, 0)
    const timer = setInterval(tick, 1000)
    return () => {
      clearTimeout(first)
      clearInterval(timer)
    }
  }, [time])
  return seconds
}

export function EnterCode({ progress, go }: StepProps) {
  const { email, by, again = 0 } = progress
  const [code, setCode] = useState('')
  const { busy, message, setMessage, run } = useTask()
  const wait = useSecondsUntil(again)
  const { muted } = useColors()
  function check(digits: string) {
    if (digits.length !== 6) return setMessage('The code has six digits.')
    run(async () => {
      try {
        const { data } = await recover('/check', { email, code: digits })
        go('reset', { token: data.token })
      } catch (error) {
        if (error instanceof ApiError && error.code === 'CODE') setCode('')
        throw error
      }
    })
  }
  return (
    <Form gap={14}>
      <Field
        label="Code"
        hint={
          `If ${email} has an account, the code is on its way to its ` +
          (by === 'email'
            ? 'email address. Nothing after a minute? Look into the spam folder too, or ask your admin for a new password.'
            : 'mobile number. Nothing after a minute? Ask your admin for a new password.')
        }
      >
        <Input
          label="Code"
          autoFocus
          value={code}
          style={styles.code}
          placeholder="000000"
          placeholderTextColor={muted + '66'}
          inputMode="numeric"
          // Both phones offer the code from the message above the keyboard.
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          maxLength={6}
          change={(text) => {
            const digits = text.replace(/\D/g, '')
            setCode(digits)
            setMessage('')
            // The last digit is as good as pressing the button.
            if (digits.length === 6) check(digits)
          }}
        />
      </Field>
      <Message>{message}</Message>
      <Button tone="primary" size="large" disabled={busy} onPress={() => check(code)}>
        {busy ? 'Checking' : 'Continue'}
      </Button>
      <View>
        <TextButton
          style={styles.centred}
          disabled={wait > 0 || busy}
          color={wait > 0 ? muted : undefined}
          onPress={() => run(async () => go('check', await askForCode(email)))}
        >
          {wait > 0 ? `Send a new code in ${wait} s` : 'Send a new code'}
        </TextButton>
        <Back go={go} />
      </View>
    </Form>
  )
}

type NewPasswordProps = { action: string; save: (password: string) => Promise<unknown> }

/** One field for a password that only its owner knows. */
function NewPassword({ action, save }: NewPasswordProps) {
  const [password, setPassword] = useState('')
  const { busy, message, setMessage, run } = useTask()
  function submit() {
    if (password.length < 8) return setMessage('Use at least eight characters.')
    run(() => save(password))
  }
  return (
    <>
      <Field label="Password" hint="Use at least eight characters.">
        <PasswordInput
          label="Password"
          autoFocus
          value={password}
          change={(text) => {
            setPassword(text)
            setMessage('')
          }}
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="go"
          onSubmitEditing={submit}
        />
      </Field>
      <Message>{message}</Message>
      <Button tone="primary" size="large" disabled={busy} onPress={submit}>
        {busy ? 'Saving' : action}
      </Button>
    </>
  )
}

export function ResetPassword({ progress: { email, token }, go }: StepProps) {
  const { accounts } = useApp()
  return (
    <Form gap={14}>
      <NewPassword
        action="Change password"
        save={async (password) => {
          await recover('/complete', { token, password })
          // The new password is right here, so nobody has to type it again.
          await accounts.signIn(email, password).catch(() => go('login'))
        }}
      />
      <Back go={go} />
    </Form>
  )
}

export function ChoosePassword() {
  const { accounts, signOut } = useApp()
  return (
    <Form gap={14}>
      <NewPassword action="Save and open the app" save={accounts.choosePassword} />
      <TextButton style={styles.centred} onPress={signOut}>
        Use another account
      </TextButton>
    </Form>
  )
}

const styles = StyleSheet.create({
  centred: { alignSelf: 'center', minHeight: 44 },
  code: { fontFamily: fonts.strong, fontSize: 28, letterSpacing: 10, textAlign: 'center' },
})
