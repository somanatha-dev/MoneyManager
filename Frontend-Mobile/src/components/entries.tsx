import { categoryLook } from '@/domain/categories.js'
import { expenses, inbound, label, levels, names, shift, sum, twelve } from '@/domain/model.js'
import { useApp } from '@/state/app'
import type { Category, EntryType, Row } from '@/types'
import { Button } from './buttons'
import { Card, CardHead, Empty, RowItem, Tile } from './cards'
import { Press } from './Press'
import { Text } from './Text'

const typeLook: Partial<Record<EntryType, [icon: string, tone: string]>> = {
  salary: ['bank', 'good'],
  income: ['in', 'good'],
  borrow: ['user', 'bill'],
  repay: ['out', 'bill'],
  invest: ['chart', 'accent'],
}

export function CategoryTile({
  cat,
  type = 'expense',
  size,
  iconSize,
}: {
  cat?: Category | null
  type?: EntryType
  size?: number
  iconSize?: number
}) {
  const look = categoryLook(cat)
  const [icon, tone] = typeLook[type] || [look.icon, 'tint-' + look.tint]
  return <Tile icon={icon} tone={tone} size={size} iconSize={iconSize} />
}

type Style = { dated?: boolean; brief?: boolean }

/** Today's entries show their time. Earlier ones show their category. `brief` shows only the date. */
export function Entry({ row, first, dated, brief }: Style & { row: Row; first?: boolean }) {
  const { db, today, fmt, open } = useApp()
  const category = db.cats.find((cat) => cat.id === row.cat)
  const credit = inbound(row)
  const title = row.note || category?.name || names[row.type]
  const time = row.date === today && twelve(row.time)
  const details = [
    dated || brief ? label(row.date, { weekday: 'short', day: 'numeric', month: 'short' }) : time,
    row.bill && 'Bill',
    !brief && !time && category && title !== category.name && category.name,
    !brief && row.type === 'expense' && levels[row.level ?? 1],
    row.type !== 'expense' && title !== names[row.type] && names[row.type],
  ]
  return (
    <RowItem
      first={first}
      lead={<CategoryTile cat={category} type={row.type} />}
      title={title}
      text={details.filter(Boolean).join(', ')}
      amount={fmt(row.amount, credit)}
      amountColor={credit ? 'good' : 'ink'}
      onPress={() => open('entry', { id: row.id })}
    />
  )
}

export function Entries({ rows, empty = 'No entries here yet.', ...style }: Style & { rows: Row[]; empty?: string }) {
  if (!rows.length) return <Empty>{empty}</Empty>
  return rows.map((row, i) => <Entry key={row.id} row={row} first={i === 0} {...style} />)
}

/** One day with its total. Days that were never checked say so. */
export function DayGroup({ day, rows, highest }: { day: string; rows: Row[]; highest?: boolean }) {
  const { db, fmt, today, open } = useApp()
  const recent = day === today ? 'Today' : day === shift(today, -1) ? 'Yesterday' : ''
  const date = label(day, {
    ...(recent ? { weekday: 'short' } : {}),
    day: 'numeric',
    month: 'short',
    ...(day.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }),
  })
  const unchecked = !db.reviewed[day] && day >= db.start && day <= today
  const openDay = () => open('review', { date: day })
  return (
    <Card>
      <CardHead title={recent || label(day, { weekday: 'long' })} text={date + (highest ? ', your highest day' : '')}>
        <Press label={'Open this day, ' + fmt(sum(expenses(rows)))} hitSlop={12} onPress={openDay}>
          <Text kind="amount">{fmt(sum(expenses(rows)))}</Text>
        </Press>
      </CardHead>
      <Entries rows={rows} empty={unchecked ? 'Nothing was added.' : 'Nothing spent.'} />
      {unchecked && (
        <Button tone="soft" onPress={openDay}>
          Check this day
        </Button>
      )}
    </Card>
  )
}
