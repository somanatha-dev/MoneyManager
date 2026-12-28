import { StatusBar } from 'expo-status-bar'
import { useRef, useState, type ComponentRef, type ReactNode } from 'react'
import { StyleSheet, View, type TextInput } from 'react-native'
import { ScrollView } from 'react-native-gesture-handler'
import Animated, { FadeIn, FadeOut, useAnimatedStyle, useDerivedValue, withTiming } from 'react-native-reanimated'
import { Backdrop } from '@/components/Backdrop'
import { Button, TextButton } from '@/components/buttons'
import { Field, Form, Input, Message } from '@/components/fields'
import { BrandMark } from '@/components/Icon'
import { Text } from '@/components/Text'
import { validEmail } from '@/domain/people.js'
import { feel } from '@/lib/haptics'
import { useKeyboard } from '@/lib/useKeyboard'
import { account } from '@/state/account'
import { useApp } from '@/state/app'
import { ease } from '@/theme/motion'
import { HeroColors, PaperColors, useColors, useTheme } from '@/theme/ThemeProvider'
import { display } from '@/theme/type'
import { useLayout } from '@/theme/useLayout'
import { PasswordInput } from './PasswordInput'

type Problem = { field?: 'email' | 'password'; text?: string }

function SignInForm() {
  const { accounts, onPhone, switchProfile } = useApp()
  const [email, setEmail] = useState(account.lastEmail)
  const [password, setPassword] = useState('')
  const [forgot, setForgot] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<Problem>({})
  const second = useRef<ComponentRef<typeof TextInput>>(null)

  function fail(next: Problem) {
    feel.problem()
    setProblem(next)
  }
  async function submit() {
    if (busy) return
    if (!validEmail(email)) return fail({ field: 'email', text: 'Enter your full email address.' })
    if (!password) return fail({ field: 'password', text: 'Enter your password.' })
    setProblem({})
    setBusy(true)
    try {
      await accounts.signIn(email.trim(), password)
    } catch (error) {
      setBusy(false)
      fail({ text: (error as Error).message })
    }
  }
  return (
    <Form gap={14}>
      <Field label="Email">
        <Input
          label="Email"
          value={email}
          change={(text) => {
            setEmail(text)
            setProblem({})
          }}
          missing={problem.field === 'email'}
          placeholder="name@example.com"
          inputMode="email"
          autoCapitalize="none"
          autoComplete="email"
          textContentType="username"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => second.current?.focus()}
        />
      </Field>
      <Field label="Password">
        <PasswordInput
          ref={second}
          label="Password"
          value={password}
          change={(text) => {
            setPassword(text)
            setProblem({})
          }}
          missing={problem.field === 'password'}
          placeholder="Your password"
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={submit}
        />
      </Field>
      <Message>{problem.text}</Message>
      <Button tone="primary" size="large" disabled={busy} onPress={submit}>
        {busy ? 'Signing in' : 'Sign in'}
      </Button>
      <View>
        <TextButton style={styles.centred} accessibilityState={{ expanded: forgot }} onPress={() => setForgot(!forgot)}>
          Forgot your password?
        </TextButton>
        {forgot && (
          <Text kind="sub" center accessibilityLiveRegion="polite" style={styles.forgot}>
            Ask the person who created your account. They can send you a link to choose a new one.
          </Text>
        )}
        {onPhone && (
          <TextButton style={styles.centred} onPress={() => switchProfile('personal')}>
            Open what is on this phone
          </TextButton>
        )}
        <TextButton style={styles.centred} onPress={() => switchProfile('demo')}>
          Look around with sample data
        </TextButton>
      </View>
    </Form>
  )
}

/** Shown while nobody is signed in. Accounts are created by an admin, so there is nothing to sign up for here. */
export function SignIn() {
  const { hero } = useTheme()
  const { width, height, insets, columns } = useLayout()
  const keyboard = useKeyboard()
  const [size, setSize] = useState(0)
  const beside = columns === 2
  const bottom = beside ? 28 : Math.max(24, insets.bottom + 12)
  // The white part moves up over the header with the keyboard. What does not fit then scrolls.
  const highest = height - insets.top - 10
  const need = keyboard ? Math.max(0, keyboard - (beside ? Math.max(0, height - size) / 2 - 8 : bottom - 12)) : 0
  const lift = Math.min(need, Math.max(0, beside ? (height - size) / 2 - insets.top - 10 : highest - size))
  const lifted = useDerivedValue(() => withTiming(lift, { duration: 220, easing: ease }), [lift])
  const place = useAnimatedStyle(() => ({ transform: [{ translateY: -lifted.get() }] }))
  const greet = useAnimatedStyle(() => ({ opacity: beside ? 1 : 1 - Math.min(1, lifted.get() / 120) }))
  return (
    <Animated.View
      entering={FadeIn.duration(220)}
      exiting={FadeOut.duration(200)}
      style={[StyleSheet.absoluteFill, { backgroundColor: hero.solid }]}
    >
      <Backdrop colours={hero.backdrop} />
      <StatusBar style="light" />
      <View style={[styles.room, beside && styles.beside]}>
        <Animated.View
          style={[
            styles.greeting,
            { paddingTop: insets.top + 20, paddingLeft: insets.left + (beside ? 20 : 26) },
            beside && styles.greetingBeside,
            greet,
          ]}
        >
          <HeroColors>
            <BrandMark width={beside ? 64 : 52} color={hero.ink} />
            <View style={styles.words}>
              <Text accessibilityRole="header" style={display(beside ? 44 : width < 360 ? 33 : 38, -0.04, 1.12)}>
                Welcome back
              </Text>
              <Text color="muted" style={styles.lede}>
                Sign in to see where your money goes.
              </Text>
            </View>
          </HeroColors>
        </Animated.View>
        <PaperColors>
          <Animated.View
            onLayout={(event) => {
              if (!keyboard) setSize(event.nativeEvent.layout.height)
            }}
            style={[{ maxHeight: need > lift && size ? size : highest }, beside && styles.panelBeside, place]}
          >
            <Paper beside={beside}>
              <ScrollView
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                bounces={false}
                contentContainerStyle={[styles.form, { paddingBottom: bottom + need - lift }]}
              >
                <SignInForm />
              </ScrollView>
            </Paper>
          </Animated.View>
        </PaperColors>
      </View>
    </Animated.View>
  )
}

function Paper({ beside, children }: { beside: boolean; children: ReactNode }) {
  const { card } = useColors()
  return (
    <>
      {!beside && <View style={[styles.skirt, { backgroundColor: card }]} />}
      <View style={[styles.paper, beside && styles.paperBeside, { backgroundColor: card }]}>{children}</View>
    </>
  )
}

const styles = StyleSheet.create({
  room: { flex: 1, justifyContent: 'flex-end' },
  beside: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 40, paddingHorizontal: 28 },
  greeting: { flex: 1, justifyContent: 'space-between', paddingRight: 26, paddingBottom: 26, minHeight: 0 },
  greetingBeside: { justifyContent: 'center', gap: 28, maxWidth: 420, paddingRight: 0 },
  words: { gap: 8 },
  lede: { fontSize: 17, lineHeight: 24 },
  panelBeside: { width: 420, maxWidth: '54%' },
  paper: { flexShrink: 1, overflow: 'hidden', borderTopLeftRadius: 34, borderTopRightRadius: 34 },
  paperBeside: { borderRadius: 34 },
  // Continues the white part below its edge while the keyboard is on its way out.
  skirt: { position: 'absolute', left: 0, right: 0, bottom: -480, height: 500 },
  form: { padding: 24, width: '100%', maxWidth: 480, alignSelf: 'center' },
  centred: { alignSelf: 'center', minHeight: 44 },
  forgot: { marginBottom: 6 },
})
