import { Button } from '@/components/buttons'
import { Text } from '@/components/Text'
import { useDownload, type Release } from '@/state/release'
import { Cover, CoverText } from './Cover'

/** Instead of the app, once the server no longer works with this version. Everything has reached the account by then. */
export function UpdateNeeded({ release }: { release: Release }) {
  const { problem, start } = useDownload(release)
  return (
    <Cover title="This version is too old">
      <CoverText>
        <Text color="muted" center>
          Install the new one to carry on. Your entries are safe in your account. Do not delete this app, the new one
          takes its place.
        </Text>
        <Button tone="primary" size="large" onPress={start}>
          {'Get version ' + release.latest.version}
        </Button>
        {!!problem && (
          <Text color="muted" center selectable accessibilityRole="alert">
            {problem}
          </Text>
        )}
      </CoverText>
    </Cover>
  )
}
