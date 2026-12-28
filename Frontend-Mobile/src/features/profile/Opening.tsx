import { StatusBar } from 'expo-status-bar'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated'
import { Backdrop } from '@/components/Backdrop'
import { Button, TextButton } from '@/components/buttons'
import { BrandMark } from '@/components/Icon'
import { Text } from '@/components/Text'
import { useApp } from '@/state/app'
import { HeroColors, useTheme } from '@/theme/ThemeProvider'

/** Covers the pages until the figures are here for the first time. After that the phone has its own copy. */
export function Opening({ offline, retry }: { offline: boolean; retry: () => void }) {
  const { hero } = useTheme()
  const { signOut } = useApp()
  return (
    <Animated.View
      entering={FadeIn.duration(180)}
      exiting={FadeOut.duration(220)}
      style={[StyleSheet.absoluteFill, styles.room, { backgroundColor: hero.solid }]}
    >
      <Backdrop colours={hero.backdrop} />
      <StatusBar style="light" />
      <HeroColors>
        <BrandMark width={64} color={hero.ink} />
        <Text kind="headline" center accessibilityLiveRegion="polite">
          {offline ? 'No connection' : 'Getting your money'}
        </Text>
        {offline ? (
          <View style={styles.offline}>
            <Text color="muted" center>
              Your figures are safe in your account. This phone needs the internet once to bring them here.
            </Text>
            <Button tone="primary" size="large" onPress={retry}>
              Try again
            </Button>
            <TextButton style={{ alignSelf: 'center' }} color={hero.ink} onPress={signOut}>
              Sign out
            </TextButton>
          </View>
        ) : (
          <ActivityIndicator color={hero.ink} />
        )}
      </HeroColors>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  room: { alignItems: 'center', justifyContent: 'center', gap: 20, padding: 32 },
  offline: { alignSelf: 'stretch', maxWidth: 380, gap: 16 },
})
