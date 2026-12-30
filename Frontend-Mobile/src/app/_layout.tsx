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
import { listenForErrors } from '@/state/reporter'
import { SavedApp } from '@/state/SavedApp'

SplashScreen.preventAutoHideAsync()
listenForErrors()

export { Crash as ErrorBoundary }

export const unstable_settings = { anchor: '(tabs)' }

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
        <Stack screenOptions={{ headerShown: false }} />
      </SavedApp>
      <ThemeReveal />
    </GestureHandlerRootView>
  )
}
