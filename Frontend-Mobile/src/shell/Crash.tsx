import type { ErrorBoundaryProps } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { useEffect } from 'react'
import { Pressable, StyleSheet, Text, useColorScheme, View } from 'react-native'
import { account } from '@/state/account'
import { palette } from '@/theme/palette'

/** Whether trying again was not enough since the app was opened. */
const tried = { before: false }

/**
 * Shown instead of an app that closes by itself. It uses nothing of the app's own parts, because one of those may be
 * what went wrong. If trying again was not enough, it also brings a new copy of the ledger from the account.
 */
export function Crash({ retry }: ErrorBoundaryProps) {
  const { canvas, ink, muted, action, onAction } = palette[useColorScheme() === 'dark' ? 'dark' : 'light'].page
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {})
  }, [])
  function again() {
    if (tried.before) account.startAgain()
    tried.before = true
    void retry()
  }
  return (
    <View style={[styles.room, { backgroundColor: canvas }]}>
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
    </View>
  )
}

const styles = StyleSheet.create({
  room: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 32 },
  title: { fontSize: 24, fontWeight: '600', textAlign: 'center' },
  text: { fontSize: 16, lineHeight: 23, maxWidth: 340, textAlign: 'center' },
  button: { minHeight: 54, marginTop: 12, paddingHorizontal: 34, borderRadius: 27, justifyContent: 'center' },
  label: { fontSize: 17, fontWeight: '600' },
})
