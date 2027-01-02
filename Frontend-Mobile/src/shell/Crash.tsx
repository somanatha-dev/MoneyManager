import type { ErrorBoundaryProps } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { useEffect, useState } from 'react'
import {
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useColorScheme,
  View,
} from 'react-native'
import { account } from '@/state/account'
import { reporter } from '@/state/reporter'
import { loadPhone, schemeOf } from '@/state/store'
import { palette } from '@/theme/palette'

/** Whether trying again was not enough since the app was opened. */
const tried = { before: false }

function chosenTheme() {
  try {
    return loadPhone().prefs.theme
  } catch {
    return undefined
  }
}

type Colours = (typeof palette)['light']['page']

const answers = { sending: 'Sending', sent: 'Sent. Thank you.', later: 'Not connected. It is sent the next time.' }
/** Whoever wants to can say what they did. That helps more than anything a program can say about itself. */
function TellMore({ colours }: { colours: Colours }) {
  const [note, setNote] = useState('')
  const [state, setState] = useState<'' | keyof typeof answers>('')
  const { ink, muted, card } = colours
  const small = [styles.small, { color: muted }]
  if (state)
    return (
      <Text accessibilityLiveRegion="polite" style={[styles.text, { color: muted }]}>
        {answers[state]}
      </Text>
    )
  async function send() {
    setState('sending')
    setState((await reporter.explain(note)) ? 'sent' : 'later')
  }
  const question = 'What did you do just before? You can leave this out.'
  const isEmpty = !note.trim()
  return (
    <View style={styles.form}>
      <Text style={[styles.question, { color: ink }]}>{question}</Text>
      <TextInput
        multiline
        accessibilityLabel={question}
        maxLength={500}
        value={note}
        onChangeText={setNote}
        style={[styles.input, { backgroundColor: card, color: ink }]}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Send"
        accessibilityState={{ disabled: isEmpty }}
        disabled={isEmpty}
        onPress={() => void send()}
        style={[styles.button, styles.quiet, { backgroundColor: card, opacity: isEmpty ? 0.5 : 1 }]}
      >
        <Text style={[styles.label, { color: ink }]}>Send</Text>
      </Pressable>
      <Text style={small}>
        {reporter.isAllowed()
          ? 'The person who runs MoneyManager hears what broke'
          : 'If you send this, the person who runs MoneyManager reads it'}
        , with your name and never with your money. Numbers are taken out.
      </Text>
    </View>
  )
}

/**
 * Shown instead of an app that closes by itself. It uses nothing of the app's own parts, because one of those may be
 * what went wrong. If trying again was not enough, it also brings a new copy of the ledger from the account.
 */
export function Crash({ error, retry }: ErrorBoundaryProps) {
  const [theme] = useState(chosenTheme)
  const colours = palette[schemeOf(theme, useColorScheme())].page
  const { canvas, ink, muted, action, onAction } = colours
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {})
  }, [])
  useEffect(() => reporter.tell('crash', error), [error])
  function again() {
    if (tried.before) account.startAgain()
    tried.before = true
    void retry()
  }
  return (
    <KeyboardAvoidingView behavior="padding" style={[styles.room, { backgroundColor: canvas }]}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.page}>
        <Text accessibilityRole="header" style={[styles.title, { color: ink }]}>
          Something went wrong
        </Text>
        <Text style={[styles.text, { color: muted }]}>
          Your entries are safe. Try again, or close the app and open it once more.
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Try again"
          onPress={again}
          style={[styles.button, { backgroundColor: action }]}
        >
          <Text style={[styles.label, { color: onAction }]}>Try again</Text>
        </Pressable>
        <TellMore colours={colours} />
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  room: { flex: 1 },
  page: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 32 },
  title: { fontSize: 24, fontWeight: '600', textAlign: 'center' },
  text: { fontSize: 16, lineHeight: 23, maxWidth: 340, textAlign: 'center' },
  button: { minHeight: 54, marginTop: 12, paddingHorizontal: 34, borderRadius: 27, justifyContent: 'center' },
  label: { fontSize: 17, fontWeight: '600', textAlign: 'center' },
  form: { width: '100%', maxWidth: 340, marginTop: 28, gap: 10 },
  question: { fontSize: 16, lineHeight: 22 },
  input: { minHeight: 92, padding: 14, borderRadius: 18, fontSize: 16, textAlignVertical: 'top' },
  quiet: { marginTop: 0 },
  small: { fontSize: 13.5, lineHeight: 19 },
})
