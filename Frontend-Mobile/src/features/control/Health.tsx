import { Card, RowItem, Tile } from '@/components/cards'
import { Text } from '@/components/Text'
import { healthRows, healthTitle } from '@/domain/control.js'
import { ReportsCard, SpaceBar } from '@/features/profile/ErrorReports'
import { useReports } from '@/features/profile/useReports'
import { ControlPage } from './ControlPage'

/** What the server can do right now, and how full the database is. */
function RightNow() {
  const { server, space, problem } = useReports()
  return (
    <Card>
      <Text kind="heading" accessibilityRole="header">
        Right now
      </Text>
      {server ? (
        healthRows(server).map(({ icon, name, text, tone }, i) => (
          <RowItem key={name} first={!i} lead={<Tile icon={icon} tone={tone || 'plain'} />} title={name} text={text} />
        ))
      ) : (
        <Text kind="sub">{problem || 'Looking it up'}</Text>
      )}
      {space && <SpaceBar space={space} />}
    </Card>
  )
}

/** Whether everything works, and what broke. It never says what anybody did. */
export function Health() {
  return (
    <ControlPage
      title="Health"
      text={healthTitle(useReports()) || 'Looking it up'}
      parts={[
        { key: 'now', node: <RightNow /> },
        { key: 'reports', side: 'right', node: <ReportsCard /> },
      ]}
    />
  )
}
