import { StatusBar } from 'expo-status-bar'
import { useEffect } from 'react'
import { BackHandler, Keyboard, StyleSheet, View } from 'react-native'
import { ScrollView } from 'react-native-gesture-handler'
import Animated, { FadeOut } from 'react-native-reanimated'
import { Backdrop } from '@/components/Backdrop'
import { BrandMark } from '@/components/Icon'
import { Text } from '@/components/Text'
import { firstName } from '@/domain/people.js'
import { EnterLock } from '@/features/lock/EnterLock'
import { useKeyboard } from '@/lib/useKeyboard'
import { useApp } from '@/state/app'
import { lock } from '@/state/lock'
import { HeroColors, useTheme } from '@/theme/ThemeProvider'
import { display } from '@/theme/type'
import { useLayout } from '@/theme/useLayout'

/**
 * Lies over everything, also over open sheets, which stay as they are. `asks` is false while the app is only in the
 * background: then there is nothing to see, and nothing to do.
 */
export function Locked({ asks }: { asks: boolean }) {
  const { hero } = useTheme()
  useEffect(() => {
    Keyboard.dismiss()
    // The back button leaves the app. It must not close what is open below.
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      BackHandler.exitApp()
      return true
    })
    return () => listener.remove()
  }, [])
  return (
    <Animated.View
      exiting={FadeOut.duration(180)}
      style={[StyleSheet.absoluteFill, { backgroundColor: hero.solid }]}
      accessibilityViewIsModal
    >
      <Backdrop colours={hero.backdrop} />
      <StatusBar style="light" />
      <HeroColors>{asks ? <Asking /> : <Quiet />}</HeroColors>
    </Animated.View>
  )
}

function Quiet() {
  const { hero } = useTheme()
  return (
    <View style={styles.quiet}>
      <BrandMark width={64} color={hero.ink} />
    </View>
  )
}

function Asking() {
  const { hero } = useTheme()
  const { accounts, setToast } = useApp()
  const { width, height, insets } = useLayout()
  const keyboard = useKeyboard()
  // A phone on its side has the greeting beside the keys.
  const beside = width > height && height < 700
  const room = { paddingTop: insets.top + 20, paddingBottom: Math.max(insets.bottom, 12) + 12 + keyboard }
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      bounces={false}
      contentContainerStyle={[styles.page, room, beside && styles.beside]}
    >
      <View style={[styles.greeting, beside && styles.greetingBeside]}>
        <BrandMark width={beside ? 44 : 56} color={hero.ink} />
        <Text center accessibilityRole="header" style={display(width < 360 ? 28 : 32, -0.035, 1.15)}>
          {'Hello, ' + firstName(accounts.me.name)}
        </Text>
      </View>
      <View style={beside && styles.half}>
        <EnterLock
          why="Open MoneyManager"
          around={beside ? 170 : 330}
          done={(reset) => {
            lock.open()
            if (reset) setToast({ message: 'The app lock is off. You can set it up again in Profile.' })
          }}
        />
      </View>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  quiet: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  page: { flexGrow: 1, justifyContent: 'center', gap: 22, paddingHorizontal: 24 },
  beside: { flexDirection: 'row', alignItems: 'center', gap: 32 },
  greeting: { alignItems: 'center', gap: 14 },
  greetingBeside: { flex: 1 },
  half: { flex: 1.3 },
})
