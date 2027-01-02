import { useState } from 'react'
import { View } from 'react-native'
import { Button, IconButton, TextButton } from '@/components/buttons'
import { Card, CardHead, DayStamp, Empty, Payday, RowItem, Tile } from '@/components/cards'
import { Entries } from '@/components/entries'
import { BillDue, RowActions } from '@/features/bills/BillDue'
import { nextPayday } from '@/domain/allowance.js'
import { amend, relative } from '@/domain/bills.js'
import { occurrenceCommand, reviewCommand } from '@/domain/commands.js'
import { notices, openLoans } from '@/domain/insights.js'
import { datePart, effective, lastDay, shift } from '@/domain/model.js'
import { useApp } from '@/state/app'
import type { SheetKind } from '@/state/sheets'
import type { LedgerData } from '@/types'

function Notices() {
  const app = useApp()
  const [all, showAll] = useState(false)
  const list = notices(app)
  const open = app.open as (kind: SheetKind, options?: object) => void
  if (!list.length) return null
  return (
    <View>
      {(all ? list : list.slice(0, 1)).map((notice, i) => (
        <RowItem
          key={notice.title}
          first={!i}
          arrow
          lead={<Tile round icon={notice.quiet ? 'clock' : 'alert'} tone={notice.quiet ? 'accent' : 'warn'} />}
          title={notice.title}
          text={notice.text}
          onPress={() => open(...notice.open)}
        />
      ))}
      {list.length > 1 && (
        <TextButton accessibilityState={{ expanded: all }} onPress={() => showAll(!all)}>
          {all ? 'Show less' : `Show ${list.length - 1} more`}
        </TextButton>
      )}
    </View>
  )
}

/** A past day with no entries: one tap says nothing was spent. */
function EmptyDay({ day, first }: { day: string; first: boolean }) {
  const { db, save, add } = useApp()
  return (
    <RowItem
      first={first}
      lead={<DayStamp day={day} warn />}
      title="Spent anything?"
      text="This day is empty"
      end={
        <RowActions>
          <Button
            size="small"
            onPress={() =>
              save({ ...db, reviewed: { ...db.reviewed, [day]: true } }, 'Nothing spent that day.', reviewCommand(day))
            }
          >
            Nothing
          </Button>
          <IconButton filled icon="plus" label="Add what I spent that day" onPress={() => add({ date: day })} />
        </RowActions>
      }
    />
  )
}

function PastBills() {
  const { data, navigate } = useApp()
  return (
    <Card>
      <CardHead title="Bills that month">
        <TextButton onPress={() => navigate('Bills')}>All bills</TextButton>
      </CardHead>
      <Entries rows={data.rows.filter((row) => row.bill)} dated empty="No bills were recorded." />
    </Card>
  )
}

/** The latest day before today, in this month, that has no entries and was never checked. */
function lastEmptyDay(db: LedgerData, today: string) {
  const used = new Set(db.rows.map((row) => row.date))
  let day = shift(today, -1)
  while (datePart(day) === datePart(today) && day >= db.start) {
    if (!db.reviewed[day] && !used.has(day)) return day
    day = shift(day, -1)
  }
  return ''
}

export function Upcoming({ current }: { current: boolean }) {
  const app = useApp()
  const { db, items, month, today, fmt, open, save, navigate, prefs } = app
  if (!current) return <PastBills />

  const payday = nextPayday(db, today)
  const until = payday || lastDay(month)
  const salary = payday && effective(db.rates, datePart(payday)).salary
  const due = items.filter((item) => item.due <= until).slice(0, 4)
  // A reminder can start before payday for a bill that falls after it.
  const reminders = items.filter(
    (item) =>
      item.due > until &&
      item.b.lead != null &&
      item.due <= shift(today, item.b.lead) &&
      !item.b.changes[item.original]?.dismissed
  )
  const loans = openLoans(db).filter((loan) => loan.due && loan.due <= until)
  const emptyDay = prefs.showInsights ? lastEmptyDay(db, today) : ''
  const noticed = prefs.showInsights && notices(app).length > 0
  const before = (part: number) =>
    noticed || (part > 0 && !!emptyDay) || (part > 1 && due.length > 0) || (part > 2 && reminders.length > 0)
  return (
    <Card>
      <CardHead title={payday ? 'Before payday' : 'Coming up'}>
        <TextButton onPress={() => navigate('Bills')}>All bills</TextButton>
      </CardHead>
      {prefs.showInsights && <Notices />}
      {emptyDay ? <EmptyDay day={emptyDay} first={!before(0)} /> : null}
      {due.map((item, i) => (
        <BillDue key={item.key} item={item} first={!i && !before(1)} />
      ))}
      {reminders.map((item, i) => (
        <RowItem
          key={item.key}
          first={!i && !before(2)}
          when={item.due}
          lead={<DayStamp day={item.due} />}
          title={item.b.name}
          text={relative(item.due, today) + ', after payday'}
          onPress={() => open('payment', { item, b: item.b })}
          end={
            <IconButton
              icon="close"
              label="Dismiss bill reminder"
              onPress={() =>
                save(
                  amend(db, item, { dismissed: true }),
                  'Reminder dismissed.',
                  occurrenceCommand(item, { dismissed: true })
                )
              }
            />
          }
        />
      ))}
      {loans.map((loan, i) => (
        <RowItem
          key={loan.id}
          first={!i && !before(3)}
          when={loan.due!}
          lead={<DayStamp day={loan.due!} warn={loan.due! < today} />}
          title={'Pay back ' + loan.note}
          text={loan.rest < loan.amount ? 'Last part of ' + fmt(loan.amount) : 'The full amount'}
          amount={fmt(loan.rest)}
          onPress={() => open('loan', { id: loan.id })}
        />
      ))}
      {!due.length && !loans.length && !reminders.length && !emptyDay && !db.bills.length && (
        <Empty
          icon="calendar"
          action={
            <TextButton style={{ alignSelf: 'center' }} onPress={() => open('addBill')}>
              Add your first bill
            </TextButton>
          }
        />
      )}
      {salary ? <Payday day={payday} title="Salary" amount={fmt(salary, true)} /> : null}
    </Card>
  )
}
