import { StatusBar } from 'expo-status-bar'
import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { FadeOut } from 'react-native-reanimated'
import { Backdrop } from '@/components/Backdrop'
import { BrandMark } from '@/components/Icon'
import { Text } from '@/components/Text'
import { HeroColors, useTheme } from '@/theme/ThemeProvider'

/** A page over everything, for when there is nothing else to show or do. */
export function Cover({ title, children }: { title: string; children: ReactNode }) {
  const { hero } = useTheme()
  return (
    // At once, and not with a fade. See SignIn.
    <Animated.View
      exiting={FadeOut.duration(220)}
      style={[StyleSheet.absoluteFill, styles.room, { backgroundColor: hero.solid }]}
    >
      <Backdrop colours={hero.backdrop} />
      <StatusBar style="light" />
      <HeroColors>
        <BrandMark width={64} color={hero.ink} />
        <Text kind="headline" center accessibilityLiveRegion="polite">
          {title}
        </Text>
        {children}
      </HeroColors>
    </Animated.View>
  )
}

/** What a cover says and offers, below its title. */
export const CoverText = ({ children }: { children: ReactNode }) => <View style={styles.text}>{children}</View>

const styles = StyleSheet.create({
  room: { alignItems: 'center', justifyContent: 'center', gap: 20, padding: 32 },
  text: { width: '100%', maxWidth: 380, gap: 16 },
})
