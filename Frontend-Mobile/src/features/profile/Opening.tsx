import { ActivityIndicator } from 'react-native'
import { Button, TextButton } from '@/components/buttons'
import { Text } from '@/components/Text'
import { Cover, CoverText } from '@/shell/Cover'
import { useApp } from '@/state/app'
import { useTheme } from '@/theme/ThemeProvider'

/** Covers the pages until the figures are here for the first time. After that the phone has its own copy. */
export function Opening({ offline, retry }: { offline: boolean; retry: () => void }) {
  const { hero } = useTheme()
  const { signOut } = useApp()
  return (
    <Cover title={offline ? 'No connection' : 'Getting your money'}>
      {offline ? (
        <CoverText>
          <Text color="muted" center>
            Your figures are safe in your account. This phone needs the internet once to bring them here.
          </Text>
          <Button tone="primary" size="large" onPress={retry}>
            Try again
          </Button>
          <TextButton style={{ alignSelf: 'center' }} color={hero.ink} onPress={signOut}>
            Sign out
          </TextButton>
        </CoverText>
      ) : (
        <ActivityIndicator color={hero.ink} />
      )}
    </Cover>
  )
}
