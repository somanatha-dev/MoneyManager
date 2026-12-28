import { StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { Chip, Chips, TextButton } from '@/components/buttons'
import { DayStamp, Empty, RowItem } from '@/components/cards'
import { Form } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { payments } from '@/domain/billCards.js'
import { amend, cadence, fullDate, retire } from '@/domain/bills.js'
import { billCommand, occurrenceCommand } from '@/domain/commands.js'
import { label, sum } from '@/domain/model.js'
import { useApp } from '@/state/app'
import { rise } from '@/theme/motion'
import { useColors } from '@/theme/ThemeProvider'
import { display } from '@/theme/type'
import type { Bill, Row } from '@/types'
import { BillHead } from './parts'
import type { ToPay } from '@/state/sheets'

type Money = (paise: number) => string

function timing(row: Row) {
  if (!row.bill?.due) return 'Refill'
  const late = Math.round((Date.parse(row.date) - Date.parse(row.bill.due)) / 86400000)
  if (late === 0) return 'Paid on time'
  return late < 0 ? 'Paid early' : `Paid ${late === 1 ? 'a day' : late + ' days'} late`
}

function lastChange(rows: Row[], fmt: Money) {
  const at = rows.findIndex((row, i) => rows[i + 1] && rows[i + 1].amount !== row.amount)
  if (at < 0) return rows.length > 1 ? 'It has cost the same every time.' : ''
  const gap = rows[at].amount - rows[at + 1].amount
  return `It went ${gap > 0 ? 'up' : 'down'} by ${fmt(Math.abs(gap))} in ${label(rows[at].date, { month: 'long' })}.`
}

function Bars({ rows }: { rows: Row[] }) {
  const { fmt, prefs } = useApp()
  const c = useColors()
  const list = rows.slice(0, 5).reverse()
  const top = Math.max(...list.map((row) => row.amount))
  const newest = list.at(-1)!.amount
  return (
    <View style={styles.bars} aria-hidden importantForAccessibility="no-hide-descendants">
      {list.map((row, i) => (
        <Animated.View key={row.id} entering={rise(i)} style={styles.bar}>
          <Text numberOfLines={1} adjustsFontSizeToFit style={display(14.5, -0.02)}>
            {fmt(row.amount)}
          </Text>
          <View
            style={[
              styles.column,
              {
                height: prefs.hidden ? 40 : Math.max(6, (row.amount / top) * 64),
                backgroundColor: row.amount === newest ? c.accent : c.bar,
              },
            ]}
          />
        </Animated.View>
      ))}
    </View>
  )
}

export function BillDetails({ b, item }: { b: Bill; item?: ToPay | null }) {
  const { db, items, today, fmt, open, save, close } = useApp()
  const live = db.bills.find((other) => other.group === b.group && other.status !== 'ended')
  const paused = live?.status === 'paused'
  const rows = payments(db, b.group)
  const unpaid = items.filter((other) => other.b.group === b.group)
  const recent = rows.slice(0, 5)
  const sameItem = items.find((other) => other.key === item?.key && other.b.id === live?.id)
  return (
    <Sheet
      title={b.name}
      header={
        <BillHead
          b={b}
          text={
            recent.length
              ? `${fmt(sum(recent))} over the last ${recent.length === 1 ? 'bill' : recent.length + ' bills'}`
              : cadence(b.interval) + (live ? (paused ? ', paused' : '') : ', stopped')
          }
        />
      }
    >
      <Form>
        {recent.length > 1 && (
          <View>
            <Bars rows={rows} />
            <Text kind="sub">{lastChange(rows, fmt)}</Text>
          </View>
        )}
        {b.notes ? <Text color="muted">{b.notes}</Text> : null}
        {live && (
          <Chips>
            <Chip icon="edit" onPress={() => open('editBill', { b: live, item: sameItem })}>
              Edit
            </Chip>
            {paused ? (
              <Chip icon="play" onPress={() => open('resume', { b: live })}>
                Resume
              </Chip>
            ) : (
              <Chip
                icon="pause"
                onPress={() =>
                  save(retire(db, live, today, 'paused'), b.name + ' paused.', billCommand(live, 'pause')) && close()
                }
              >
                Pause
              </Chip>
            )}
            {live.interval === null && !paused && (
              <Chip icon="check" onPress={() => open('payment', { b: live, item: { b: live } })}>
                Record a refill
              </Chip>
            )}
          </Chips>
        )}
        {unpaid.length > 0 && (
          <View>
            <Text kind="headingSmall">Still to pay</Text>
            {unpaid.map((other, i) => (
              <RowItem
                key={other.key}
                first={!i}
                lead={<DayStamp day={other.due} warn={other.due < today} />}
                title={other.amount ? fmt(other.amount) : 'No price yet'}
                text={
                  label(other.due, { month: 'long', year: 'numeric' }) +
                  (other.estimate && other.amount ? ', estimate' : '')
                }
                onPress={() => open('payment', { b: other.b, item: other })}
                end={
                  <TextButton
                    label={'Skip ' + fullDate(other.due)}
                    onPress={() =>
                      save(
                        amend(db, other, { skip: true }),
                        b.name + ' skipped once.',
                        occurrenceCommand(other, { skip: true })
                      )
                    }
                  >
                    Skip
                  </TextButton>
                }
              />
            ))}
          </View>
        )}
        <View>
          <Text kind="headingSmall">Paid</Text>
          {rows.map((row, i) => (
            <RowItem
              key={row.id}
              first={!i}
              lead={<DayStamp day={row.date} />}
              title={timing(row)}
              text={fullDate(row.date)}
              amount={fmt(row.amount)}
              onPress={() => open('entry', { id: row.id })}
            />
          ))}
          {!rows.length && <Empty icon="clock">No payments yet.</Empty>}
        </View>
      </Form>
    </Sheet>
  )
}

const styles = StyleSheet.create({
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, height: 98, marginBottom: 8 },
  bar: { flex: 1, alignItems: 'center', gap: 5 },
  column: {
    width: '100%',
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
  },
})
