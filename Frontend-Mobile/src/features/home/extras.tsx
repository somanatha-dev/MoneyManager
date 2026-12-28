import { StyleSheet, View } from 'react-native'
import { Button, TextButton } from '@/components/buttons'
import { Card, Note, Tile } from '@/components/cards'
import { Icon } from '@/components/Icon'
import { Press } from '@/components/Press'
import { Text } from '@/components/Text'
import { openLoans } from '@/domain/insights.js'
import { useApp } from '@/state/app'
import { useColors } from '@/theme/ThemeProvider'
import { display } from '@/theme/type'

export function WelcomeBanner() {
  const { changePrefs, begin, own } = useApp()
  return (
    <Card style={styles.banner}>
      <Text kind="sub" color="ink">
        You’re looking at sample data.
      </Text>
      <View style={styles.actions}>
        <TextButton onPress={() => changePrefs({ exploring: true })}>Keep exploring</TextButton>
        <Button tone="soft" size="small" onPress={begin}>
          {own ? 'Open my money' : 'Sign in'}
        </Button>
      </View>
    </Card>
  )
}

function Balance({
  icon,
  tone,
  name,
  value,
  onPress,
}: {
  icon: string
  tone: string
  name: string
  value: string
  onPress: () => void
}) {
  const { muted } = useColors()
  return (
    <Press label={name + ', ' + value} shrink={0.98} onPress={onPress} style={styles.fill}>
      <Card style={styles.balance}>
        <View style={styles.between}>
          <Tile icon={icon} tone={tone} />
          <Icon name="right" size={18} color={muted} />
        </View>
        <Text kind="sub" numberOfLines={1}>
          {name}
        </Text>
        <Text numberOfLines={1} adjustsFontSizeToFit style={display(27, -0.04, 1.18)}>
          {value}
        </Text>
      </Card>
    </Press>
  )
}

export function Balances() {
  const { db, data, fmt, open } = useApp()
  const loans = openLoans(db)
  return (
    <View style={styles.pair}>
      <Balance icon="wallet" tone="accent" name="Cash balance" value={fmt(data.cash)} onPress={() => open('cash')} />
      {data.debt > 0 ? (
        <Balance
          icon="user"
          tone="bill"
          name={loans.length === 1 ? 'You owe ' + loans[0].note : 'You owe'}
          value={fmt(data.debt)}
          onPress={() => open('debt')}
        />
      ) : (
        <Balance
          icon="chart"
          tone="bill"
          name="Invested this month"
          value={fmt(data.invest)}
          onPress={() => open('list', { title: 'Invested', type: 'invest', addType: 'invest' })}
        />
      )}
    </View>
  )
}

export function HomeFoot() {
  const { open, assist } = useApp()
  return (
    <View style={styles.foot}>
      <Note icon="lock">{assist ? 'Sample only. Clears when you leave.' : 'Saved on this phone.'}</Note>
      <TextButton icon="sliders" onPress={() => open('custom')}>
        Change this page
      </TextButton>
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  banner: { paddingVertical: 12, paddingRight: 12, gap: 2, borderRadius: 26 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4, columnGap: 14 },
  pair: { flexDirection: 'row', gap: 12 },
  balance: { padding: 16, paddingVertical: 16 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  foot: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: 16,
    paddingHorizontal: 10,
  },
})
