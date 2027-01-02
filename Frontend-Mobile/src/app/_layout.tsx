import 'expo-sqlite/localStorage/install'
import { DMSans_400Regular } from '@expo-google-fonts/dm-sans/400Regular'
import { DMSans_500Medium } from '@expo-google-fonts/dm-sans/500Medium'
import { DMSans_600SemiBold } from '@expo-google-fonts/dm-sans/600SemiBold'
import { Manrope_600SemiBold } from '@expo-google-fonts/manrope/600SemiBold'
import { useFonts } from 'expo-font'
import { Stack } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { useEffect } from 'react'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { Crash } from '@/shell/Crash'
import { ThemeReveal } from '@/shell/ThemeReveal'
import { useApp } from '@/state/app'
import { listenForErrors } from '@/state/reporter'
import { SavedApp } from '@/state/SavedApp'
import { useSeveral } from '@/state/useSeveral'

SplashScreen.preventAutoHideAsync()
listenForErrors()

export { Crash as ErrorBoundary }

export const unstable_settings = { anchor: '(tabs)' }

/** The pages with money, or those of the super admin page. The others are not even there. */
function Pages() {
  const { control } = useApp()
  // While a circle covers everything, nobody sees a page slide away, and the next one would only wait for it.
  const { covered } = useSeveral()
  return (
    <Stack screenOptions={{ headerShown: false, animation: covered ? 'none' : 'default' }}>
      <Stack.Protected guard={!control}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="ask" />
        <Stack.Screen name="profile" />
        <Stack.Screen name="people" />
      </Stack.Protected>
      <Stack.Protected guard={control}>
        <Stack.Screen name="control" />
      </Stack.Protected>
    </Stack>
  )
}

export default function RootLayout() {
  const [loaded, failed] = useFonts({ DMSans_400Regular, DMSans_500Medium, DMSans_600SemiBold, Manrope_600SemiBold })
  const ready = loaded || !!failed
  useEffect(() => {
    if (ready) SplashScreen.hideAsync()
  }, [ready])
  if (!ready) return null
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SavedApp>
        <Pages />
      </SavedApp>
      <ThemeReveal />
    </GestureHandlerRootView>
  )
}
