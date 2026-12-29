import { View } from 'react-native'
import { RowItem, Tile } from '@/components/cards'
import { Text } from '@/components/Text'
import { entryCount } from '@/components/words'
import { sum, twelve } from '@/domain/model.js'
import { dayHints } from '@/domain/observe.js'
import { useApp, type Assist } from '@/state/app'
import type { BillItem, Row } from '@/types'

type OfferProps = { icon: string; title: string; text?: string; onPress: () => void }

function Offer({ icon, ...row }: OfferProps) {
  return <RowItem first lead={<Tile icon={icon} />} arrow {...row} />
}

const asking = /\?$|^(?:why|how|what|when|which|can|could|did|do|is|are|am|will|should|compare|show)\b/i

/** Leads from a search to Activity with its filters, or to the chat. */
export function SearchHelp({ text, found, rows }: Parameters<NonNullable<Assist['search']>>[0]) {
  const { fmt, ask, showEntries } = useApp()
  const question = asking.test(text)
  if (!found && !question) return null
  return (
    <View>
      {found && (
        <Offer
          icon="sliders"
          title={found.chips.map(({ label }) => label).join(', ')}
          text={`${entryCount(rows.length)}, ${fmt(sum(rows))}. Open in Activity`}
          onPress={() => showEntries(found.filters)}
        />
      )}
      {question && ask && <Offer icon="spark" title={`Ask “${text}”`} onPress={() => ask(text)} />}
    </View>
  )
}

/** What may be missing or saved twice on a day, for the nightly review. Nothing is shown when nothing stands out. */
export function DayHints({ day }: { day: string }) {
  const { db, today, fmt, items, open } = useApp()
  const { twins, usual, bills } = dayHints(db, day, today)
  const nameOf = (row: Row) => row.note || db.cats.find(({ id }) => id === row.cat)?.name || 'An entry'
  const due = bills.map(({ key }) => items.find((item) => item.key === key)).filter((item): item is BillItem => !!item)
  if (!twins.length && !usual.length && !due.length) return null
  return (
    <View style={{ marginBottom: 14 }}>
      <Text kind="headingSmall" accessibilityRole="header">
        Worth a look
      </Text>
      {twins.map(([row, other]) => (
        <Offer
          key={other.id}
          icon="copy"
          title={`${nameOf(other)} is here twice`}
          text={`${fmt(other.amount)} at ${twelve(row.time)} and ${twelve(other.time)}`}
          onPress={() => open('entry', { id: other.id })}
        />
      ))}
      {due.map((item) => (
        <Offer
          key={item.key}
          icon="calendar"
          title={`Did you pay ${item.b.name}?`}
          text={item.amount == null ? 'Due this day' : `Due this day, ${fmt(item.amount)}`}
          onPress={() => open('bill', { item, b: item.b })}
        />
      ))}
      {usual.map((row) => (
        <Offer
          key={row.id}
          icon="plus"
          title={`${nameOf(row)}?`}
          text="You often buy this on such a day"
          onPress={() => open('entry', { id: row.id, copy: true, date: day })}
        />
      ))}
    </View>
  )
}
