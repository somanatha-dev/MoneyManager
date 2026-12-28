import { useState } from 'react'
import { StyleSheet } from 'react-native'
import { Button, TextButton } from '@/components/buttons'
import { DayStamp, Empty, Payday, RowItem, Tile } from '@/components/cards'
import { Switch } from '@/components/controls'
import { Text } from '@/components/Text'
import { nextPayday } from '@/domain/allowance.js'
import { billIcon } from '@/domain/billCards.js'
import { cadence, fullDate, retire } from '@/domain/bills.js'
import { billCommand } from '@/domain/commands.js'
import { datePart, effective, label, newest, shift } from '@/domain/model.js'
import { useApp } from '@/state/app'
import type { BillItem } from '@/types'

type Match = (name: string) => boolean
const page = 25

export function Upcoming({ match, bring }: { match: Match; bring: (group: string) => void }) {
  const { db, items, today, fmt, open } = useApp()
  const [all, showAll] = useState(false)
  const payday = nextPayday(db, today)
  const salary = payday && effective(db.rates, datePart(payday)).salary
  const list = items.filter((item) => match(item.b.name))
  const near = all ? list : list.filter((item) => item.due <= shift(today, 40))
  const cut = near.findIndex((item) => item.due >= payday)
  const at = cut < 0 ? near.length : cut
  const paused = db.bills.filter((b) => b.status === 'paused' && match(b.name))
  const row = (item: BillItem, first: boolean) => (
    <RowItem
      key={item.key}
      first={first}
      lead={<DayStamp day={item.due} warn={item.due < today} />}
      title={item.b.name}
      text={
        (item.due < today ? 'Late, ' : '') +
        cadence(item.b.interval) +
        (!item.amount ? ', no price yet' : item.estimate ? ', estimate' : '')
      }
      amount={item.amount ? fmt(item.amount) : ''}
      onPress={() => bring(item.b.group)}
    />
  )
  return (
    <>
      {near.slice(0, at).map((item, i) => row(item, !i))}
      {!!payday && near.length > 0 && (
        <Payday
          day={payday}
          title="Payday"
          text={label(payday, { month: 'long' }) + ' starts here'}
          amount={salary ? fmt(salary, true) : ''}
        />
      )}
      {near.slice(at).map((item, i) => row(item, !i))}
      {!list.length && <Empty icon="calendar">Nothing is due.</Empty>}
      {list.length > near.length && <TextButton onPress={() => showAll(true)}>Show later dates</TextButton>}
      {paused.length > 0 && (
        <Text kind="headingSmall" style={styles.heading}>
          Paused
        </Text>
      )}
      {paused.map((b, i) => (
        <RowItem
          key={b.id}
          first={!i}
          lead={<Tile icon={billIcon(b)} />}
          title={b.name}
          text={cadence(b.interval)}
          end={
            <Button
              tone="soft"
              size="small"
              icon="play"
              label={'Resume ' + b.name}
              onPress={() => open('resume', { b })}
            >
              Resume
            </Button>
          }
        />
      ))}
    </>
  )
}

export function Paid({ match }: { match: Match }) {
  const { db, fmt, open } = useApp()
  const [shown, show] = useState(page)
  const rows = db.rows.filter((row) => row.bill && match(row.bill.name)).sort(newest)
  if (!rows.length) return <Empty icon="check">Paid bills will show here.</Empty>
  return (
    <>
      {rows.slice(0, shown).map((row, i) => (
        <RowItem
          key={row.id}
          first={!i}
          lead={<DayStamp day={row.date} />}
          title={row.bill!.name}
          text={row.bill!.due ? 'Was due ' + fullDate(row.bill!.due) : 'Refill, ' + fullDate(row.date)}
          amount={fmt(row.amount)}
          onPress={() => open('entry', { id: row.id })}
        />
      ))}
      {rows.length > shown && <TextButton onPress={() => show(shown + page * 2)}>Show earlier bills</TextButton>}
    </>
  )
}

export function Schedules({ match }: { match: Match }) {
  const { db, items, today, open, save } = useApp()
  const list = db.bills.filter((b) => b.status !== 'ended' && match(b.name))
  if (!list.length) return <Empty icon="calendar">No bills yet.</Empty>
  return list.map((b, i) => {
    const active = b.status === 'active'
    const next = items.find((item) => item.b.id === b.id)
    const state = !active ? ', paused' : next ? ', next ' + label(next.due) : b.interval === null ? '' : ', finished'
    return (
      <RowItem
        key={b.id}
        first={!i}
        lead={<Tile icon={billIcon(b)} />}
        title={b.name}
        text={cadence(b.interval) + state}
        onPress={() => open('bill', { b, item: next })}
        end={
          <Switch
            on={active}
            label={b.name + ' schedule'}
            change={() =>
              active
                ? save(retire(db, b, today, 'paused'), b.name + ' paused.', billCommand(b, 'pause'))
                : open('resume', { b })
            }
          />
        }
      />
    )
  })
}

const styles = StyleSheet.create({ heading: { marginTop: 20, marginBottom: 2 } })
