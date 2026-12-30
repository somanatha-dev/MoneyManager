import { useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Button, Buttons, TextButton } from '@/components/buttons'
import { RowItem } from '@/components/cards'
import { Segments, Switch } from '@/components/controls'
import { Field, Form, Message } from '@/components/fields'
import { Icon } from '@/components/Icon'
import { Shake } from '@/components/Shake'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { PasswordInput } from '@/features/profile/PasswordInput'
import { fingerOf, type Finger } from '@/lib/finger'
import { feel } from '@/lib/haptics'
import { useTask } from '@/lib/useTask'
import { useApp } from '@/state/app'
import type { SheetOptions } from '@/state/sheets'
import { lock, lockTimes, pinLength, tooEasy, useLock, type LockKind } from '@/state/lock'
import { useColors } from '@/theme/ThemeProvider'
import { useLayout } from '@/theme/useLayout'
import { AbovePad, Dots, Pad } from './Pad'
import { EnterLock } from './EnterLock'

const names = { fingerprint: 'Fingerprint', face: 'Face' }
/** What opens the app, in a few words. */
export const waysOf = (finger: boolean) => (finger ? 'Fingerprint, or password' : 'Password only')

/** What the phone offers. `undefined` until it has answered. */
function useFinger() {
  const [finger, setFinger] = useState<Finger | null>()
  useEffect(() => {
    let isOpen = true
    void fingerOf().then((found) => isOpen && setFinger(found))
    return () => {
      isOpen = false
    }
  }, [])
  return finger
}

type WaysProps = { finger: Finger | null | undefined; value: boolean; choose: (finger: boolean) => void }

/** The two ways to open the app. The password always works, so nobody is locked out by a wet finger. */
function Ways({ finger, value, choose }: WaysProps) {
  const { accentText } = useColors()
  const tick = <Icon name="check" color={accentText} weight={2.4} />
  const pick = (next: boolean) => {
    feel.select()
    choose(next)
  }
  return (
    <View>
      {finger && (
        <RowItem
          first
          style={styles.way}
          title={names[finger] + ', or password'}
          text="When the finger does not work, the password does"
          end={value && tick}
          onPress={() => pick(true)}
        />
      )}
      <RowItem
        first={!finger}
        style={styles.way}
        title="Password only"
        text={finger === null ? 'This phone has no fingerprint saved' : 'Typed each time'}
        end={!value && tick}
        onPress={() => pick(false)}
      />
    </View>
  )
}

/** Choosing the app password: once, and once more. `done` gets it, and may throw what went wrong. */
function Choose({ done }: { done: (kind: LockKind, words: string) => Promise<void> }) {
  const [kind, setKind] = useState<LockKind>('digits')
  const [first, setFirst] = useState('')
  const [words, setWords] = useState('')
  const [problem, setProblem] = useState({ text: '', count: 0 })
  const { busy, message, run } = useTask()
  const { height } = useLayout()
  const fail = (text: string) => {
    setProblem(({ count }) => ({ text, count: count + 1 }))
    setWords('')
  }
  function submit(typed: string) {
    if (!first) {
      const easy = tooEasy(kind, typed)
      if (easy) return fail(easy)
      setFirst(typed)
      setWords('')
      return setProblem({ ...problem, text: '' })
    }
    if (typed !== first) {
      setFirst('')
      return fail('These two were not the same. Start again.')
    }
    void run(async () => {
      try {
        await done(kind, typed)
      } catch (error) {
        setFirst('')
        setWords('')
        throw error
      }
    })
  }
  const change = (typed: string) => {
    setWords(typed)
    if (problem.text) setProblem({ ...problem, text: '' })
    // The last dot is seen to fill before the next step begins.
    if (kind === 'digits' && typed.length === pinLength) setTimeout(() => submit(typed), 120)
  }
  const told = problem.text || message
  const isPin = kind === 'digits'
  const top = (
    <>
      <Text color="muted" center>
        {first
          ? 'Type it once more, so that no wrong key locks you out.'
          : 'It only opens the app on this phone. Signing in still needs your normal password.'}
      </Text>
      <Shake when={problem.count}>
        {isPin ? (
          <Dots count={words.length} />
        ) : (
          <Field label={first ? 'App password, once more' : 'App password'}>
            <PasswordInput
              key={first ? 'again' : 'first'}
              label="App password"
              autoFocus
              value={words}
              change={change}
              autoComplete="off"
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => words && submit(words)}
            />
          </Field>
        )}
      </Shake>
      {!!told && <Message>{told}</Message>}
    </>
  )
  const other = !first && (
    <TextButton
      style={styles.centred}
      onPress={() => {
        setKind(isPin ? 'text' : 'digits')
        setWords('')
        setProblem({ ...problem, text: '' })
      }}
    >
      {isPin ? 'Use letters instead' : `Use ${pinLength} digits instead`}
    </TextButton>
  )
  if (isPin)
    return (
      <AbovePad top={top} below={other}>
        <Pad
          digits={words}
          change={change}
          disabled={busy || words.length === pinLength}
          around={height < 520 ? 130 : 430}
        />
      </AbovePad>
    )
  return (
    <Form gap={14}>
      {top}
      <Button tone="primary" size="large" disabled={!words || busy} onPress={() => submit(words)}>
        Continue
      </Button>
      {other}
    </Form>
  )
}

/** Whether the finger really works is seen before anybody relies on it. */
async function tryFinger() {
  const answer = await lock.finger('Use your finger for MoneyManager')
  if (answer === 'gone') throw new Error('Your finger does not work right now. Choose “Password only”, or try later.')
  if (answer === 'no') throw new Error('The finger was not checked. Try again, or choose “Password only”.')
}

function TurnOn() {
  const { accounts, close, setToast } = useApp()
  const finger = useFinger()
  const [chosen, setChosen] = useState<{ kind: LockKind; words: string } | null>(null)
  const [way, setWay] = useState(true)
  const { busy, message, setMessage, run } = useTask()
  async function finish(kind: LockKind, words: string, withFinger: boolean) {
    if (withFinger) await tryFinger()
    await lock.turnOn({ who: accounts.me.id, kind, words, finger: withFinger }).catch(() => {
      throw new Error('This phone could not keep it. Nothing was changed.')
    })
    feel.saved()
    setToast({ message: 'App lock is on.' })
    close()
  }
  if (!chosen)
    return (
      <Sheet title="Choose an app password">
        <Choose
          done={async (kind, words) => {
            // Without a finger on this phone there is nothing to choose.
            if (!(finger ?? (await fingerOf()))) return finish(kind, words, false)
            setChosen({ kind, words })
          }}
        />
      </Sheet>
    )
  return (
    <Sheet
      title="How should it open?"
      footer={
        <>
          <Message>{message}</Message>
          <Button
            tone="primary"
            size="large"
            disabled={busy}
            onPress={() => run(() => finish(chosen.kind, chosen.words, way))}
          >
            Switch on
          </Button>
        </>
      }
    >
      <Ways
        finger={finger}
        value={way}
        choose={(next) => {
          setWay(next)
          setMessage('')
        }}
      />
    </Sheet>
  )
}

const timeNames = Object.keys(lockTimes) as (keyof typeof lockTimes)[]

function Settings({ renew }: { renew: () => void }) {
  const { accounts, close, setToast } = useApp()
  const { mine } = useLock(accounts.me.id)
  const finger = useFinger()
  const { message, run } = useTask()
  if (!mine) return null
  return (
    <Sheet
      title="App lock"
      footer={
        <>
          <Message>{message}</Message>
          <Buttons>
            <Button
              grow
              onPress={() => {
                lock.turnOff()
                setToast({ message: 'App lock is off.' })
                close()
              }}
            >
              Switch off
            </Button>
            <Button grow tone="primary" onPress={() => close()}>
              Done
            </Button>
          </Buttons>
        </>
      }
    >
      <Form>
        <Ways
          finger={finger}
          value={mine.finger && !!finger}
          choose={(next) =>
            run(async () => {
              if (next && !mine.finger) await tryFinger()
              lock.change({ finger: next })
            })
          }
        />
        <Field label="Lock again after">
          <Segments
            label="Lock again after"
            values={timeNames}
            value={timeNames.find((name) => lockTimes[name] === mine.after) ?? '1 minute'}
            select={(name) => lock.change({ after: lockTimes[name] })}
          />
        </Field>
        <View>
          <RowItem
            first
            title="Hide in recent apps"
            text="Also stops screenshots of the app"
            end={<Switch on={mine.hide} label="Hide in recent apps" change={() => lock.change({ hide: !mine.hide })} />}
          />
          <RowItem title="Change the app password" text="It is only for this phone" arrow onPress={renew} />
        </View>
      </Form>
    </Sheet>
  )
}

function Renew({ back }: { back: () => void }) {
  const { accounts, setToast } = useApp()
  const { mine } = useLock(accounts.me.id)
  return (
    <Sheet title="Choose a new app password">
      <Choose
        done={async (kind, words) => {
          await lock.turnOn({ who: accounts.me.id, kind, words, finger: !!mine?.finger })
          setToast({ message: 'Your new app password works now.' })
          back()
        }}
      />
    </Sheet>
  )
}

/** Everything about the app lock. Whoever wants to change it first shows that it is theirs. `off` is the short way out. */
export function LockSheet({ off }: SheetOptions['lock']) {
  const { accounts, close, setToast } = useApp()
  const { mine } = useLock(accounts.me.id)
  const [wasOn] = useState(!!mine)
  const [sure, setSure] = useState(false)
  const [renewing, setRenewing] = useState(false)
  const { height } = useLayout()
  if (!wasOn) return <TurnOn />
  if (renewing) return <Renew back={() => setRenewing(false)} />
  if (sure) return <Settings renew={() => setRenewing(true)} />
  return (
    <Sheet title={off ? 'Switch the app lock off?' : 'App lock'}>
      <EnterLock
        why={off ? 'Switch the app lock off' : 'Change the app lock'}
        around={height < 520 ? 130 : 400}
        onSheet
        done={(reset) => {
          if (!off && !reset) return setSure(true)
          lock.turnOff()
          setToast({ message: 'App lock is off.' })
          close()
        }}
      />
    </Sheet>
  )
}

const styles = StyleSheet.create({
  way: { minHeight: 64 },
  centred: { alignSelf: 'center' },
})
