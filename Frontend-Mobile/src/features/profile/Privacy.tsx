import { StyleSheet, View } from 'react-native'
import { RowItem, Tile } from '@/components/cards'
import { Switch } from '@/components/controls'
import { Form } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { historyName, historyText, privacy, reportsPromise } from '@/domain/privacy.js'
import { useApp } from '@/state/app'

/** The switch for error reports, in Profile and next to what is said about them. */
export function ReportsSwitch() {
  const { prefs, changePrefs } = useApp()
  const isSent = prefs.reports !== false
  return <Switch on={isSent} label="Send error reports" change={() => changePrefs({ reports: !isSent })} />
}

/** What is kept, who sees it, and how to leave. */
export function Privacy() {
  const { open } = useApp()
  return (
    <Sheet title="Your privacy">
      <Form gap={20}>
        {privacy.map(({ icon, title, text }) => (
          <View key={title} style={styles.promise}>
            <Tile icon={icon} />
            <View style={styles.words}>
              <Text kind="name" accessibilityRole="header">
                {title}
              </Text>
              <Text color="muted">{text}</Text>
            </View>
          </View>
        ))}
        <RowItem
          lead={<Tile icon="clock" />}
          title={historyName}
          text={historyText}
          arrow
          onPress={() => open('history', { mine: true })}
        />
        <RowItem
          lead={<Tile icon="alert" />}
          title="Send error reports"
          text={reportsPromise}
          end={<ReportsSwitch />}
        />
      </Form>
    </Sheet>
  )
}

const styles = StyleSheet.create({
  promise: { flexDirection: 'row', gap: 14 },
  words: { flex: 1, minWidth: 0, gap: 4 },
})
