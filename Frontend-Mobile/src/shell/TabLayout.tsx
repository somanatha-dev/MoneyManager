import { Tabs } from 'expo-router/js-tabs'
import { useColors } from '@/theme/ThemeProvider'
import { useLayout } from '@/theme/useLayout'
import { TabBar } from './Dock'

/**
 * The four main screens. The bar floats over them on phones and stands at the side on large tablets.
 * Each one shows at once when its tab is pressed. The marker on the bar slides across.
 */
export function TabLayout() {
  const { wide } = useLayout()
  const { canvas } = useColors()
  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{
        headerShown: false,
        // Each page decides for itself when it is drawn. See appScreen.
        lazy: false,
        tabBarPosition: wide ? 'left' : 'bottom',
        sceneStyle: { backgroundColor: canvas },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="activity" options={{ title: 'Activity' }} />
      <Tabs.Screen name="plan" options={{ title: 'Plan' }} />
      <Tabs.Screen name="reports" options={{ title: 'Reports' }} />
    </Tabs>
  )
}
