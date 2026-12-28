import { StyleSheet, View } from 'react-native'
import { Button } from '@/components/buttons'
import { Note, Pair, RowItem } from '@/components/cards'
import { Press } from '@/components/Press'
import { Text } from '@/components/Text'
import { fullDate } from '@/domain/bills.js'
import { money } from '@/domain/model.js'
import { useColors } from '@/theme/ThemeProvider'
import type { BillItem } from '@/types'
import type { Change, ProposalKind, Reply } from './types'
import { usePreview } from './usePreview'

const reviewLabels: Record<ProposalKind, string> = {
  entries: 'Review entries',
  goal: 'Review savings goal',
  setup: 'Review starting plan',
  bills: 'Review bills',
  budget: 'Review budget',
  purchase: 'Explore purchase',
}

function Changes({ groups }: { groups: Change[] }) {
  const { panel } = usePreview()
  const c = useColors()
  const most = Math.max(1, ...groups.map(({ diff }) => Math.abs(diff)))
  return (
    <View style={{ marginTop: 14 }}>
      <Text kind="headingSmall">Change by category</Text>
      {groups.map(({ name, now, then, diff }) => {
        const amount = (diff > 0 ? '+' : '') + money(diff)
        return (
          <Press
            key={name}
            shrink={1}
            label={name + ', ' + amount}
            onPress={() => panel({ view: 'rows', rows: now, prior: then, title: name })}
            style={styles.change}
          >
            <Text kind="sub" color="ink" numberOfLines={1} style={{ width: '30%' }}>
              {name}
            </Text>
            <View style={[styles.track, { backgroundColor: c.raised }]}>
              <View
                style={[
                  styles.bar,
                  { width: `${(Math.abs(diff) * 100) / most}%`, backgroundColor: diff < 0 ? c.good : c.barOver },
                ]}
              />
            </View>
            <Text kind="amount" style={styles.changeAmount}>
              {amount}
            </Text>
          </Press>
        )
      })}
    </View>
  )
}

function DueBill({ item, first }: { item: BillItem; first: boolean }) {
  const { items, open, panel } = usePreview()
  const live = items.find((other) => other.key === item.key)
  return (
    <RowItem
      first={first}
      title={item.b.name}
      text={fullDate(item.due)}
      amount={item.amount == null ? 'No price yet' : (item.estimate ? 'about ' : '') + money(item.amount)}
      arrow
      onPress={() => (live ? open('bill', { item: live, b: live.b }) : panel({ view: 'stale' }))}
    />
  )
}

/** One reply: a sentence, the figures behind it, and what can be done with them. `id` is set in a chat. */
export function Answer({ answer, id }: { answer: Reply; id?: string }) {
  const { db, panel, open } = usePreview()
  const { text, metrics = [], groups = [], bills = [], source, action, proposal } = answer
  const confirmed = !!id && db.confirmed?.includes(id)
  return (
    <View style={{ gap: 2 }}>
      <Text selectable style={styles.text}>
        {text}
      </Text>
      {metrics.map(({ name, value, rows }) => (
        <Pair
          key={name}
          name={name}
          value={money(value)}
          onPress={rows?.length ? () => panel({ view: 'rows', rows, title: name }) : undefined}
        />
      ))}
      {groups.length > 0 && <Changes groups={groups} />}
      {bills.map((item, i) => (
        <DueBill key={item.key} item={item} first={!i} />
      ))}
      {source && (
        <Text kind="small" style={{ marginTop: 10 }}>
          {source}
        </Text>
      )}
      {action && (
        <Button icon="plus" onPress={() => open(action)} style={styles.action}>
          Add bill
        </Button>
      )}
      {proposal && confirmed && (
        <View style={styles.action}>
          <Note icon="check" color="good">
            Confirmed in preview
          </Note>
        </View>
      )}
      {proposal && id && !confirmed && (
        <Button tone="primary" onPress={() => panel({ view: 'proposal', proposal, id })} style={styles.action}>
          {reviewLabels[proposal.kind]}
        </Button>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  text: { marginBottom: 6, fontSize: 17, lineHeight: 25 },
  action: { alignSelf: 'flex-start', marginTop: 12 },
  change: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  changeAmount: { minWidth: 80, textAlign: 'right', fontSize: 16 },
  track: { flex: 1, height: 10, borderRadius: 5, overflow: 'hidden' },
  bar: { height: 10, minWidth: 4, borderRadius: 5 },
})
