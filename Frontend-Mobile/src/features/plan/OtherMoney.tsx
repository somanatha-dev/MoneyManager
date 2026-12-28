import { Button } from '@/components/buttons'
import { Card, CardHead, RowItem, Tile } from '@/components/cards'
import { entryCommand } from '@/domain/commands.js'
import { changeEntry, earlier, label, lastDay, newest, ofType, uid } from '@/domain/model.js'
import { useApp } from '@/state/app'
import type { EntryType, Row } from '@/types'

/** Salary, investments, other income and cash. */
export function OtherMoney() {
  const { db, data, month, today, time, rate, payDate, salaryDue, prefs, fmt, open, save } = useApp()
  const cutoff = earlier(today, lastDay(month))
  const latest = (type: EntryType): Row | undefined => ofType(data.rows, type).sort(newest)[0]
  const salary = latest('salary')
  const describe = (row?: Row) => (row ? `${row.note ? row.note + ', ' : ''}${label(row.date)}` : 'Nothing this month')

  function salaryArrived() {
    const manual = () => open('entry', { type: 'salary', date: cutoff })
    if (prefs.hidden || !rate.salary) return manual()
    const row: Row = { id: uid(), type: 'salary', amount: rate.salary, note: 'Monthly salary', date: cutoff, time }
    try {
      save(changeEntry(db, row), `Salary added, ${fmt(row.amount)}`, entryCommand(row))
    } catch {
      manual()
    }
  }

  const salaryText = salary
    ? 'Arrived ' + label(salary.date)
    : db.included === month
      ? 'Counted in your starting cash'
      : rate.salary
        ? (salaryDue ? 'Due ' : 'Expected ') + label(payDate)
        : 'Not set'
  return (
    <Card>
      <CardHead title="Other money" />
      <RowItem
        first
        lead={<Tile icon="bank" />}
        title="Salary"
        text={salaryText}
        amount={salaryDue ? undefined : fmt(salary?.amount || rate.salary || 0)}
        onPress={() => (salary ? open('entry', { id: salary.id }) : open('salary'))}
        end={
          salaryDue && (
            <Button tone="soft" size="small" haptic="tap" onPress={salaryArrived}>
              It arrived
            </Button>
          )
        }
      />
      <RowItem
        lead={<Tile icon="chart" />}
        title="Investments"
        text={describe(latest('invest'))}
        amount={fmt(data.invest)}
        onPress={() => open('list', { title: 'Invested', type: 'invest', addType: 'invest' })}
      />
      <RowItem
        lead={<Tile icon="in" />}
        title="Other income"
        text={describe(latest('income'))}
        amount={fmt(data.income)}
        onPress={() => open('list', { title: 'Other income', type: 'income', addType: 'income' })}
      />
      <RowItem
        lead={<Tile icon="wallet" />}
        title="Cash balance"
        text={`Opened ${label(month + '-01', { month: 'long' })} at ${fmt(data.opening)}`}
        amount={fmt(data.cash)}
        onPress={() => open('cash', {})}
      />
    </Card>
  )
}
