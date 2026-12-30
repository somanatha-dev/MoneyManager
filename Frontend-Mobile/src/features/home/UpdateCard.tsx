import { Button, Buttons } from '@/components/buttons'
import { Card, CardHead } from '@/components/cards'
import { Text } from '@/components/Text'
import { releases, useDownload, type Release } from '@/state/release'

/** Says that there is a newer version. Nobody has to take it, so it can be put away for a week. */
export function UpdateCard({ release }: { release: Release }) {
  const { problem, start } = useDownload(release)
  return (
    <Card style={{ gap: 14 }}>
      <CardHead
        title={`Version ${release.latest.version} is here`}
        text={release.notes || 'Install it over this one. Your entries stay.'}
      />
      {!!problem && (
        <Text kind="sub" selectable accessibilityRole="alert">
          {problem}
        </Text>
      )}
      <Buttons>
        <Button grow onPress={releases.putAway}>
          Later
        </Button>
        <Button grow tone="primary" icon="download" onPress={start}>
          Get it
        </Button>
      </Buttons>
    </Card>
  )
}
