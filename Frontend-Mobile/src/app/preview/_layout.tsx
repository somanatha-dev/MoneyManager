import { Stack } from 'expo-router'
import { PreviewApp } from '@/features/preview/PreviewApp'

export const unstable_settings = { anchor: '(tabs)' }

export default function PreviewLayout() {
  return (
    <PreviewApp>
      <Stack screenOptions={{ headerShown: false }} />
    </PreviewApp>
  )
}
