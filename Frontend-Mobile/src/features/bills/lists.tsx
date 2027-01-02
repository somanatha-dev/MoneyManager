import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Button, TextButton } from '@/components/buttons'
import { DayStamp, Empty, MonthHead, Payday, RowItem, Tile } from '@/components/cards'
import { Switch } from '@/components/controls'
import { Text } from '@/components/Text'
import { lowerFirst } from '@/components/words'
import { nextPayday } from '@/domain/allowance.js'
import { billIcon } from '@/domain/billCards.js'
import { agenda, agendaEnd, byMonth, cadence, fullDate, monthName, relative, retire } from '@/domain/bills.js'
import { billCommand } from '@/domain/commands.js'
import { datePart, effective, label, newest, sum } from '@/domain/model.js'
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
  const near = all ? list : list.filter((item) => item.due <= agendaEnd(today))
  const paused = db.bills.filter((b) => b.status === 'paused' && match(b.name))
  const row = (item: BillItem, first: boolean) => (
    <RowItem
      key={item.key}
      first={first}
      when={item.due}
      lead={<DayStamp day={item.due} warn={item.due < today} />}
      title={item.b.name}
      text={
        (item.due < today ? 'Late, ' + lowerFirst(cadence(item.b.interval)) : cadence(item.b.interval)) +
        (!item.amount ? ', no price yet' : item.estimate ? ', estimate' : '')
      }
      amount={item.amount ? fmt(item.amount) : ''}
      onPress={() => bring(item.b.group)}
    />
  )
  return (
    <>
      {agenda(near, payday).map(({ month, list: days, total, about }, at) => (
        <View key={month}>
          <MonthHead
            first={!at}
            title={monthName(month, today)}
            amount={total ? (about ? 'about ' : '') + fmt(total) : ''}
          />
          {days.map(({ day, item }, i) =>
            item ? (
              // No line above the first one of a month, and none below payday.
              row(item, !i || !days[i - 1]!.item)
            ) : (
              <Payday
                key="payday"
                day={day}
                title="Payday"
                text={relative(day, today)}
                amount={salary ? fmt(salary, true) : ''}
              />
            )
          )}
        </View>
      ))}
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
  const { db, today, fmt, open } = useApp()
  const [shown, show] = useState(page)
  const rows = db.rows.filter((row) => row.bill && match(row.bill.name)).sort(newest)
  if (!rows.length) return <Empty icon="check">Paid bills will show here.</Empty>
  // Whole months, because each one has its total.
  const last = datePart(rows[Math.min(shown, rows.length) - 1]!.date)
  const end = rows.filter((row) => datePart(row.date) >= last).length
  return (
    <>
      {byMonth(rows.slice(0, end), (row) => row.date).map(({ month, list }, at) => (
        <View key={month}>
          <MonthHead first={!at} title={monthName(month, today)} amount={fmt(sum(list))} />
          {list.map((row, i) => (
            <RowItem
              key={row.id}
              first={!i}
              when={row.date}
              lead={<DayStamp day={row.date} />}
              title={row.bill!.name}
              text={row.bill!.due ? 'Was due ' + fullDate(row.bill!.due) : 'Refill'}
              amount={fmt(row.amount)}
              onPress={() => open('entry', { id: row.id })}
            />
          ))}
        </View>
      ))}
      {rows.length > end && <TextButton onPress={() => show(end + page * 2)}>Show earlier bills</TextButton>}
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
