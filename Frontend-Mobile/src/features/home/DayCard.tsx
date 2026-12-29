import { View } from 'react-native'
import { Button, TextButton } from '@/components/buttons'
import { Card, CardHead, Note } from '@/components/cards'
import { Entries } from '@/components/entries'
import { Press } from '@/components/Press'
import { Text } from '@/components/Text'
import { reviewCommand } from '@/domain/commands.js'
import { during, expenses, label, sum } from '@/domain/model.js'
import { useApp } from '@/state/app'

/** More than these are behind “See all”. */
const limit = 5

/** One day's entries, with a single tap to say the list is complete. */
export function DayCard() {
  const { db, date, today, fmt, save, open } = useApp()
  const rows = during(db.rows, date, date)
  const checked = db.reviewed[date]
  const isToday = date === today
  const name = isToday ? 'today' : label(date, { weekday: 'long' })
  const total = fmt(sum(expenses(rows)))
  const openDay = () => open('review', { date })
  return (
    <Card>
      <CardHead title={isToday ? 'Today' : label(date, { weekday: 'short', day: 'numeric', month: 'short' })}>
        <Press label={'Open this day, ' + total} hitSlop={12} onPress={openDay}>
          <Text kind="amount">{total}</Text>
        </Press>
      </CardHead>
      <Entries
        rows={rows.slice(0, limit)}
        empty={checked ? 'Nothing spent.' : isToday ? 'Nothing added yet today.' : 'Nothing was added.'}
      />
      {rows.length > limit && <TextButton onPress={openDay}>{'See all ' + rows.length}</TextButton>}
      <View style={{ marginTop: 10, minHeight: 34, justifyContent: 'center' }}>
        {checked ? (
          <Note icon="check" color="good">
            Checked. Nothing is missing.
          </Note>
        ) : (
          <Button
            icon="check"
            haptic="tap"
            onPress={() =>
              save(
                { ...db, reviewed: { ...db.reviewed, [date]: true } },
                rows.length ? 'Day checked.' : 'Nothing spent that day.',
                reviewCommand(date)
              )
            }
          >
            {rows.length ? 'That’s everything for ' + name : 'Nothing spent ' + (isToday ? 'today' : 'that day')}
          </Button>
        )}
      </View>
    </Card>
  )
}
