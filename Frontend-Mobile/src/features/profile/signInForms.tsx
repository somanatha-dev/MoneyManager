import { useEffect, useRef, useState, type ComponentProps, type ComponentRef, type ReactNode } from 'react'
import { StyleSheet, View, type TextInput } from 'react-native'
import { Button, TextButton } from '@/components/buttons'
import { Note } from '@/components/cards'
import { Field, Form, Input, Message } from '@/components/fields'
import { Text } from '@/components/Text'
import type { CodeStep } from '@/domain/account.js'
import { leftText } from '@/domain/leaving.js'
import type { Paused } from '@/domain/stopped.js'
import { validEmail } from '@/domain/people.js'
import { addHelp } from '@/domain/several.js'
import { ApiError, request } from '@/lib/api'
import { feel } from '@/lib/haptics'
import { useTask } from '@/lib/useTask'
import { account, several } from '@/state/account'
import { useApp } from '@/state/app'
import { onThisPhone } from '@/state/store'
import { useColors } from '@/theme/ThemeProvider'
import { fonts } from '@/theme/type'
import { PasswordInput } from './PasswordInput'

/**
 * The ways through signing in: an email and a password, on a new phone also a code, or for a forgotten password a code and
 * a new one.
 */
export type Step = 'login' | 'prove' | 'spare' | 'ask' | 'check' | 'reset' | 'choose' | 'paused' | 'review' | 'leave'
/** Kept from one step to the next. */
export type Progress = {
  email: string
  by?: 'mobile' | 'email'
  again?: number
  token?: string
  /** The password was right, and this phone still needs a code. */
  proof?: CodeStep
  /** Why the last step had to be done again, or what was done in it. */
  told?: string
  /** The password was right, and the account is suspended. */
  stopped?: Paused
}
export type StepProps = { progress: Progress; go: (step: Step, change?: Partial<Progress>) => void }

/** Nobody is signed in yet, so this does not go through the account. */
const recover = (step: string, body: object) => request('/auth/recovery' + step, { method: 'POST', body })

/** Asks for a code, and says how it is sent and when the next one can be asked for. */
async function askForCode(email: string) {
  const { data } = await recover('', { email })
  return { by: data.by, again: Date.now() + data.wait * 1000 } as Partial<Progress>
}

/** Signs in, unless the account is suspended. Then a page says why, and what is still possible. */
async function orPaused(go: StepProps['go'], email: string, task: () => Promise<unknown>) {
  try {
    await task()
  } catch (error) {
    if (!(error instanceof ApiError) || !error.stopped) throw error
    go('paused', { email, stopped: error.stopped, told: '' })
  }
}

/** What the page with the code needs to know. */
const proving = (proof: CodeStep) => ({ proof, again: Date.now() + proof.wait * 1000, told: '' })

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
  const [told, setTold] = useState(progress.told)
  const { closed, adding, list } = several.get()
  const second = useRef<ComponentRef<typeof TextInput>>(null)

  function fail(field: string, text: string) {
    feel.problem()
    setMissing(field)
    setMessage(text)
  }
  function submit() {
    if (!validEmail(email)) return fail('email', 'Enter your full email address.')
    if (!password) return fail('password', 'Enter your password.')
    setTold('')
    run(() =>
      orPaused(go, email.trim(), async () => {
        const proof = await accounts.signIn(email.trim(), password)
        if (proof) go('prove', { email: email.trim(), ...proving(proof) })
      })
    )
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
      <Message>{message || told}</Message>
      {!!closed && !message && !told && <Message tone="good">{leftText(closed)}</Message>}
      <Button tone="primary" size="large" disabled={busy} onPress={submit}>
        {busy ? 'Signing in' : 'Sign in'}
      </Button>
      <View>
        <TextButton style={styles.centred} onPress={() => go('ask', { email: email.trim() })}>
          Forgot your password?
        </TextButton>
        <Text kind="sub" center>
          {adding && list.length ? addHelp : 'New here? Ask the person who runs MoneyManager for an account.'}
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

export const Back = ({ go }: Pick<StepProps, 'go'>) => (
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

type CodeFormProps = {
  hint: string
  /** When the next code can be asked for. */
  again: number
  check: (code: string) => Promise<unknown>
  sendAgain: () => Promise<unknown>
  /** What is wrong before anybody has typed anything. */
  problem?: string
  /** The words of a button that cannot be taken back. It always has to be pressed. */
  forGood?: string
  children?: ReactNode
}
/** Six digits from an email or a text message, and a way to get new ones. */
export function CodeForm({ hint, again, check, sendAgain, problem, forGood, children }: CodeFormProps) {
  const [code, setCode] = useState('')
  const { busy, message, setMessage, run } = useTask()
  const wait = useSecondsUntil(again)
  const { muted } = useColors()
  function submit(digits: string) {
    if (digits.length !== 6) return setMessage('The code has six digits.')
    run(async () => {
      try {
        await check(digits)
      } catch (error) {
        if (error instanceof ApiError && error.code === 'CODE') setCode('')
        throw error
      }
    })
  }
  return (
    <Form gap={14}>
      <Field label="Code" hint={hint}>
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
            if (digits.length === 6 && !forGood) submit(digits)
          }}
        />
      </Field>
      <Message>{message || problem}</Message>
      <Button tone={forGood ? 'danger' : 'primary'} size="large" disabled={busy} onPress={() => submit(code)}>
        {busy ? 'Checking' : (forGood ?? 'Continue')}
      </Button>
      <View>
        <TextButton
          style={styles.centred}
          disabled={wait > 0 || busy}
          color={wait > 0 ? muted : undefined}
          onPress={() => run(sendAgain)}
        >
          {wait > 0 ? `Send a new code in ${wait} s` : 'Send a new code'}
        </TextButton>
        {children}
      </View>
    </Form>
  )
}

export function EnterCode({ progress, go }: StepProps) {
  const { email, by, again = 0 } = progress
  return (
    <CodeForm
      hint={
        `If ${email} has an account, the code is on its way to its ` +
        (by === 'email'
          ? 'email address. Nothing after a minute? Look into the spam folder too, or ask the person who runs MoneyManager.'
          : 'mobile number. Nothing after a minute? Ask the person who runs MoneyManager.')
      }
      again={again}
      check={async (code) => {
        const { data } = await recover('/check', { email, code })
        go('reset', { token: data.token })
      }}
      sendAgain={async () => go('check', await askForCode(email))}
    >
      <Back go={go} />
    </CodeForm>
  )
}

const problems = {
  mail: 'The email could not be sent just now. Try again in a few minutes.',
  limit: 'There were too many codes today. Use the last one, or ask for a new password with “Forgot your password?”.',
}
/** After some minutes the password is needed once more. */
export async function orStartOver(go: StepProps['go'], task: () => Promise<unknown>) {
  try {
    await task()
  } catch (error) {
    if (!(error instanceof ApiError) || error.code !== 'TICKET') throw error
    go('login', { told: error.message })
  }
}

/** The password was right, and this phone has not proven itself yet. */
export function ProveIt({ progress, go }: StepProps) {
  const { accounts } = useApp()
  const { proof, email, again = 0 } = progress
  const { ticket, to, problem, spare } = proof!
  return (
    <CodeForm
      hint={
        problem
          ? ''
          : `It is on its way to ${to} and works for 10 minutes. Nothing after a minute? Look into the spam folder too. If that is not your address, ask the person who runs MoneyManager.`
      }
      problem={problem && problems[problem]}
      again={again}
      check={(code) => orStartOver(go, () => orPaused(go, email, () => accounts.enterCode(ticket, code)))}
      sendAgain={() =>
        orStartOver(go, async () => {
          const { problem: next, ...sent } = await account.sendCodeAgain(ticket)
          go('prove', proving({ ...proof!, ...sent, problem: next }))
        })
      }
    >
      {spare && (
        <TextButton style={styles.centred} onPress={() => go('spare')}>
          Use a recovery code
        </TextButton>
      )}
      <Back go={go} />
    </CodeForm>
  )
}

export function SpareCode({ progress: { proof, email }, go }: StepProps) {
  const { accounts } = useApp()
  const [code, setCode] = useState('')
  const { busy, message, setMessage, run } = useTask()
  function submit() {
    if (!code.trim()) return setMessage('Enter the code.')
    run(() => orStartOver(go, () => orPaused(go, email, () => accounts.enterCode(proof!.ticket, code))))
  }
  return (
    <Form gap={14}>
      <Field label="Recovery code">
        <Input
          label="Recovery code"
          autoFocus
          value={code}
          placeholder="ABCD-EFGH-JKLM-NPQR"
          autoCapitalize="characters"
          autoCorrect={false}
          autoComplete="off"
          maxLength={40}
          returnKeyType="go"
          onSubmitEditing={submit}
          change={(text) => {
            setCode(text)
            setMessage('')
          }}
        />
      </Field>
      <Message>{message}</Message>
      <Button tone="primary" size="large" disabled={busy} onPress={submit}>
        {busy ? 'Checking' : 'Continue'}
      </Button>
      <Back go={go} />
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
          await account.resetPassword(token!, password, email)
          // The new password is right here, so nobody has to type it again.
          await orPaused(go, email, async () => {
            const proof = await accounts.signIn(email, password)
            if (proof) go('prove', proving(proof))
          }).catch(() => go('login'))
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
