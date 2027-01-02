import { StatusBar } from 'expo-status-bar'
import { useEffect, useState, type ReactNode } from 'react'
import { BackHandler, StyleSheet, View } from 'react-native'
import { ScrollView } from 'react-native-gesture-handler'
import Animated, { useAnimatedStyle, useDerivedValue, withTiming } from 'react-native-reanimated'
import { Backdrop } from '@/components/Backdrop'
import { Enter } from '@/components/Enter'
import { BrandMark } from '@/components/Icon'
import { useHeld } from '@/components/Over'
import { Text } from '@/components/Text'
import { useKeyboard } from '@/lib/useKeyboard'
import { IconButton } from '@/components/buttons'
import { addText, addTitle } from '@/domain/several.js'
import { leaveName, leaveText, pausedTitle, pausedUntil, reviewName, reviewText } from '@/domain/stopped.js'
import { account, several } from '@/state/account'
import { useApp } from '@/state/app'
import { useSeveral } from '@/state/useSeveral'
import { ease } from '@/theme/motion'
import { HeroColors, PaperColors, useColors, useTheme } from '@/theme/ThemeProvider'
import { display } from '@/theme/type'
import { useLayout } from '@/theme/useLayout'
import { PausedLeave, PausedPage, PausedReview } from './pausedForms'
import {
  AskForCode,
  ChoosePassword,
  EnterCode,
  Login,
  ProveIt,
  ResetPassword,
  SpareCode,
  type Progress,
  type Step,
} from './signInForms'

const steps = {
  login: ['Welcome back', 'Sign in to see where your money goes.', Login],
  prove: ['Enter the code', 'This phone is new here. A code by email shows that it is you.', ProveIt],
  spare: ['Use a recovery code', 'It is on the paper that you printed. Each one works once.', SpareCode],
  ask: [
    'Forgot your password?',
    'We send a code to the email address in your account, if you have confirmed it.',
    AskForCode,
  ],
  check: ['Enter the code', 'It has six digits and works for 10 minutes.', EnterCode],
  reset: ['Choose a new password', 'You will be signed out everywhere else.', ResetPassword],
  choose: [
    'Choose your own password',
    'Somebody else chose the one you just used. Pick one that only you know.',
    ChoosePassword,
  ],
  // Only for a suspended account. Until when stands below the title.
  paused: [pausedTitle, '', PausedPage],
  review: [reviewName, reviewText + '.', PausedReview],
  leave: [leaveName + '?', leaveText, PausedLeave],
} as const

/**
 * The only way in. The super admin creates the accounts, so there is nothing to sign up for here. Whoever signs in with
 * a password that somebody else chose picks their own before anything opens.
 */
export function SignIn() {
  const { accounts } = useApp()
  const [at, setAt] = useState<Step>('login')
  const [progress, setProgress] = useState<Progress>(() => ({ email: account.lastEmail() }))
  const { adding, list, choosing } = useSeveral()
  // Somebody is signed in already, and adds another account or comes back to one.
  const isMore = useHeld(!!adding && (list.length > 1 || !adding.email))
  const step = useHeld<Step>(accounts.me.temporary && !adding ? 'choose' : at)
  const [named, words, StepForm] = steps[step]
  const isNew = useHeld(isMore && step === 'login' && !adding?.email)
  const back = useHeld(choosing ? 'Back to the accounts' : 'Back')
  const [title, lede] = isNew
    ? [addTitle, addText]
    : [named, step === 'paused' ? pausedUntil(progress.stopped ?? {}) : words]
  function go(next: Step, change: Partial<Progress> = {}) {
    setProgress((old) => ({ ...old, ...change }))
    setAt(next)
  }
  // The back button of Android leaves the forgotten password or the account to add, not the app.
  useEffect(() => {
    if (step === 'choose' || (step === 'login' && !isMore)) return
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (step === 'login') several.stopAdding()
      else setAt(step === 'review' || step === 'leave' ? 'paused' : 'login')
      return true
    })
    return () => back.remove()
  }, [step, isMore])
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
    <View style={[StyleSheet.absoluteFill, { backgroundColor: hero.solid }]}>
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
            {isMore ? (
              <IconButton icon="left" label={back} style={styles.back} onPress={several.stopAdding} />
            ) : (
              <BrandMark width={beside ? 64 : 52} color={hero.ink} />
            )}
            <View style={styles.words}>
              <Text accessibilityRole="header" style={display(beside ? 44 : width < 360 ? 33 : 38, -0.04, 1.12)}>
                {title}
              </Text>
              <Text color="muted" style={styles.lede}>
                {lede}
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
                <Enter key={step} as="appear">
                  <StepForm progress={progress} go={go} />
                </Enter>
              </ScrollView>
            </Paper>
          </Animated.View>
        </PaperColors>
      </View>
    </View>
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
  back: { alignSelf: 'flex-start', marginLeft: -8 },
  words: { gap: 8 },
  lede: { fontSize: 17, lineHeight: 24 },
  panelBeside: { width: 420, maxWidth: '54%' },
  paper: { flexShrink: 1, overflow: 'hidden', borderTopLeftRadius: 34, borderTopRightRadius: 34 },
  paperBeside: { borderRadius: 34 },
  // Continues the white part below its edge while the keyboard is on its way out.
  skirt: { position: 'absolute', left: 0, right: 0, bottom: -480, height: 500 },
  form: { padding: 24, width: '100%', maxWidth: 480, alignSelf: 'center' },
})
