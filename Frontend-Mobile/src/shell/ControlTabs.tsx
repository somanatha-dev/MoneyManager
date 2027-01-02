import { Tabs } from 'expo-router/js-tabs'
import { useColors } from '@/theme/ThemeProvider'
import { useLayout } from '@/theme/useLayout'
import { ControlBar } from './Dock'

/** The pages of the super admin page. */
export function ControlTabs() {
  const { wide } = useLayout()
  const { canvas } = useColors()
  return (
    <Tabs
      tabBar={(props) => <ControlBar {...props} />}
      screenOptions={{
        headerShown: false,
        tabBarPosition: wide ? 'left' : 'bottom',
        sceneStyle: { backgroundColor: canvas },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Overview' }} />
      <Tabs.Screen name="people" options={{ title: 'People' }} />
      <Tabs.Screen name="controls" options={{ title: 'Controls' }} />
      <Tabs.Screen name="health" options={{ title: 'Health' }} />
      <Tabs.Screen name="you" options={{ title: 'You' }} />
    </Tabs>
  )
}
