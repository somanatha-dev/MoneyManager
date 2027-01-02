import { StyleSheet, View } from 'react-native'
import { Button, Buttons } from '@/components/buttons'
import { Between, DayStamp, Empty, Pair, RowItem } from '@/components/cards'
import { SplitBar } from '@/components/charts/parts'
import { CategoryTile, Entry } from '@/components/entries'
import { Form } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { SheetList } from '@/components/SheetList'
import { Text } from '@/components/Text'
import { entryCount } from '@/components/words'
import { allowance, dayIsOver } from '@/domain/allowance.js'
import { spentByCategory } from '@/domain/insights.js'
import {
  datePart,
  during,
  earlier,
  expenses,
  findMatches,
  label,
  lastDay,
  levels,
  ofType,
  outstanding,
  ratio,
  shift,
  sum,
  summary,
} from '@/domain/model.js'
import { useApp } from '@/state/app'
import type { SheetOptions } from '@/state/sheets'
import { useColors } from '@/theme/ThemeProvider'
import { display, fonts } from '@/theme/type'
import type { EntryType } from '@/types'
import { joinNames } from './story'

/** The dates a sheet covers: the ones it was opened with, or the month being shown. */
function useRange(options: { from?: string; to?: string }) {
  const { month, today } = useApp()
  return { from: options.from || month + '-01', to: options.to || earlier(today, lastDay(month)) }
}

const Shared = ({ from, to, left }: { from: string; to: string; left: number }) => (
  <Pair
    name={left === 1 ? 'For ' + label(to) : `Shared over ${label(from)} to ${label(to)}`}
    value={left === 1 ? '1 day' : left + ' days'}
  />
)

/** The sum behind "₹X a day", one line for each step. */
export function AllowanceDetail() {
  const { db, data, month, today, time, fmt, open, close } = useApp()
  const c = useColors()
  const share = month === datePart(today) ? allowance(db, today, dayIsOver(db, today, time)) : null
  const monthTitle = label(month + '-01', { month: 'long' })
  const list = (title: string, fixed: boolean) => () => open('list', { title, type: 'expense', fixed })
  const minus = (value: number) => (value > 0 ? '−' + fmt(value) : fmt(0))
  if (data.budget == null)
    return (
      <Sheet
        title="No limit yet"
        footer={
          <Button tone="primary" size="large" onPress={() => open('budget')}>
            Set a limit
          </Button>
        }
      >
        <Text color="muted">There is no limit for {monthTitle}. Set one to see what you can spend each day.</Text>
      </Sheet>
    )
  const free = share ? share.free : data.left || 0
  const kept = share?.bills.filter((item) => item.amount) || []
  return (
    <Sheet
      title={`How ${monthTitle} adds up`}
      footer={
        <Buttons>
          <Button grow onPress={() => open('budget')}>
            Change my limit
          </Button>
          <Button grow tone="primary" onPress={() => close()}>
            Got it
          </Button>
        </Buttons>
      }
    >
      <Form>
        <View>
          <Pair name={`Your ${monthTitle} limit`} value={fmt(data.budget)} onPress={() => open('budget')} />
          {!!share?.before && (
            <Pair name={`The days before you started on ${label(db.start)}`} value={minus(share.before)} />
          )}
          <Pair name="Everyday spending" value={minus(data.everyday)} onPress={list('Everyday spending', false)} />
          <Pair name="Paid bills" value={minus(data.fixed)} onPress={list('Paid bills', true)} />
          {!!share?.kept && (
            <Pair
              name={kept.length === 1 ? 'Kept for ' + kept[0].b.name : 'Kept for bills'}
              value={minus(share.kept)}
            />
          )}
          <Pair
            total
            name={free < 0 ? 'Over your limit' : share ? 'Free to spend' : 'Left at the end'}
            value={fmt(Math.abs(free))}
          />
          {share && <Shared from={share.from} to={share.last} left={share.left} />}
        </View>
        {share?.isShort && share.money && (
          <View>
            <Text color="muted">You have less than that, so your money decides:</Text>
            <Pair name="Cash you have" value={fmt(share.money.cash)} onPress={() => open('cash')} />
            {share.money.bills > 0 && <Pair name="Bills until then" value={minus(share.money.bills)} />}
            {share.money.loans > 0 && <Pair name="Loans to pay back" value={minus(share.money.loans)} />}
            {share.money.goals > 0 && <Pair name="Put aside for goals" value={minus(share.money.goals)} />}
            <Pair
              total
              name={share.money.late ? 'Yours until your salary comes' : share.payday ? 'Yours until payday' : 'Yours'}
              value={fmt(share.money.free)}
            />
            <Shared from={share.from} to={share.money.until} left={share.money.left} />
          </View>
        )}
        {share && (
          <View style={[styles.each, { backgroundColor: c.accentSoft }]}>
            <Text color="accentText" style={{ fontFamily: fonts.strong }}>
              Each day
            </Text>
            <Text color="accentText" style={display(34, -0.04)}>
              {fmt(share.daily)}
            </Text>
          </View>
        )}
        {!!share?.pending && <Text color="muted">Some bills have no price yet, so they are not taken off here.</Text>}
        {data.fixedUnpaid > 0 && (
          <Text color="muted">{fmt(data.fixedUnpaid)} set aside for bills is not recorded yet.</Text>
        )}
        {data.fixedOver > 0 && <Text color="muted">Bills cost {fmt(data.fixedOver)} more than you set aside.</Text>}
      </Form>
    </Sheet>
  )
}

export function CashDetail(options: SheetOptions['cash']) {
  const { db, fmt, open } = useApp()
  const { from, to } = useRange(options)
  const data = summary(db, from, to)
  const steps: [title: string, value: number, type: EntryType][] = [
    ['Salary', data.salary, 'salary'],
    ['Other income', data.income, 'income'],
    ['Borrowed', data.borrow, 'borrow'],
    ['Spent', -data.expense, 'expense'],
    ['Invested', -data.invest, 'invest'],
    ['Paid back', -data.repay, 'repay'],
  ]
  return (
    <Sheet title="How your cash adds up" footer={<Button onPress={() => open('opening')}>Change starting cash</Button>}>
      <Form>
        <Text color="muted">
          {`From ${label(from)} to ${label(to)}. Borrowed money is in your cash, and still owed.`}
        </Text>
        <View>
          <Pair name="You started with" value={fmt(data.opening)} />
          {steps.map(([title, value, type]) => (
            <Pair
              key={type}
              name={title}
              value={fmt(value, true)}
              onPress={value ? () => open('list', { title, type, from, to }) : undefined}
            />
          ))}
          <Pair total name={data.cash < 0 ? 'Short by' : 'Still yours'} value={fmt(Math.abs(data.cash))} />
          <Pair name="You still owe" value={fmt(data.debt)} onPress={data.debt ? () => open('debt') : undefined} />
        </View>
      </Form>
    </Sheet>
  )
}

export function DebtDetail() {
  const { db, month, today, data, fmt, open } = useApp()
  const cutoff = earlier(today, lastDay(month))
  const then = { ...db, rows: db.rows.filter((row) => row.date <= cutoff) }
  return (
    <Sheet
      title="What you owe"
      footer={
        <Button icon="plus" onPress={() => open('entry', { type: 'borrow' })}>
          Record a loan
        </Button>
      }
    >
      <Form>
        <Text color="muted">What you borrowed, less what you paid back by {label(cutoff)}.</Text>
        <View>
          {ofType(then.rows, 'borrow').map((loan) => (
            <Pair
              key={loan.id}
              name={loan.note}
              value={outstanding(then, loan) ? fmt(outstanding(then, loan)) : 'Paid back'}
              onPress={() => open('loan', { id: loan.id })}
            />
          ))}
          <Pair total name="You still owe" value={fmt(data.debt)} />
        </View>
      </Form>
    </Sheet>
  )
}

export function DayList(options: SheetOptions['dayList']) {
  const { db, fmt, open } = useApp()
  const { from, to } = useRange(options)
  const days: string[] = []
  for (let day = to; day >= from; day = shift(day, -1)) days.push(day)
  return (
    <SheetList
      title="Every day"
      data={days}
      keyOf={(day) => day}
      empty={<Empty>Nothing here yet.</Empty>}
      render={(day, i) => {
        const rows = expenses(during(db.rows, day, day))
        const unchecked = !db.reviewed[day] && day >= db.start
        const names = joinNames(spentByCategory(db, rows).map((cat) => cat.name))
        return (
          <RowItem
            first={!i}
            when={day}
            lead={<DayStamp day={day} warn={unchecked} />}
            title={rows.length === 1 ? '1 expense' : (rows.length || 'No') + ' expenses'}
            text={[unchecked && 'To check', datePart(from) !== datePart(to) && label(day), names]
              .filter(Boolean)
              .join(', ')}
            amount={fmt(sum(rows))}
            onPress={() => open('review', { date: day })}
          />
        )
      }}
    />
  )
}

export function PriorityDetail({ level, ...options }: SheetOptions['priority']) {
  const { db, fmt, open, prefs } = useApp()
  const range = useRange(options)
  const rows = expenses(during(db.rows, range.from, range.to)).filter((row) => row.level === level)
  const total = sum(rows)
  return (
    <Sheet title={levels[level]}>
      <Text kind="figure">{fmt(total)}</Text>
      {spentByCategory(db, rows).map((cat, i) => (
        <RowItem
          key={cat.id}
          first={!i}
          lead={<CategoryTile cat={cat} />}
          title={cat.name}
          text={!prefs.hidden && `${ratio(cat.amount, total)}% of this`}
          amount={fmt(cat.amount)}
          onPress={() => open('breakdown', { ...range, cat: cat.id, level })}
        />
      ))}
      {!rows.length && <Empty icon="pie">Nothing here.</Empty>}
    </Sheet>
  )
}

type ListProps = Partial<SheetOptions['list']> & Partial<SheetOptions['breakdown']>

/** Entries of one kind, or of one category. */
export function EntryList({ title, type, cat, level, fixed, addType, ...options }: ListProps) {
  const { db, fmt, open, prefs } = useApp()
  const c = useColors()
  const range = useRange(options)
  const all = during(db.rows, range.from, range.to)
  const rows = findMatches(
    fixed == null ? all : all.filter((row) => !!row.fixed === fixed),
    db,
    { type, cat, level: level == null ? '' : String(level) },
    prefs.hidden
  )
  const category = db.cats.find((item) => item.id === cat)
  const own = category ? expenses(all).filter((row) => row.cat === cat) : []
  const oneLevel = category && typeof level === 'number' ? level : null
  const total = sum(rows)
  return (
    <SheetList
      title={
        category ? category.name + (oneLevel == null ? '' : ', ' + levels[oneLevel].toLowerCase()) : title || 'Entries'
      }
      data={rows}
      keyOf={(row) => row.id}
      render={(row, i) => <Entry row={row} first={!i} dated />}
      empty={<Empty>Nothing here yet.</Empty>}
      intro={
        <>
          <Between>
            <Text kind="figure">{fmt(total)}</Text>
            <Text kind="sub">{entryCount(rows.length)}</Text>
          </Between>
          {category && oneLevel == null && rows.length > 0 && (
            <SplitBar
              thin
              hidden={prefs.hidden}
              parts={levels.map((name, i) => ({
                key: name,
                value: sum(own.filter((row) => row.level === i)),
                color: c.levels[i],
              }))}
            />
          )}
          {category && oneLevel != null && !prefs.hidden && (
            <Text color="muted">
              {`That is ${ratio(total, sum(own))}% of the ${fmt(sum(own))} you spent on ${category.name}, and ${ratio(
                total,
                sum(expenses(all).filter((row) => row.level === oneLevel))
              )}% of all ${levels[oneLevel].toLowerCase()} spending.`}
            </Text>
          )}
        </>
      }
      footer={
        oneLevel != null ? (
          <Button onPress={() => open('breakdown', { ...range, cat: cat!, level: '' })}>
            {'Everything in ' + category!.name}
          </Button>
        ) : addType ? (
          <Button tone="primary" size="large" icon="plus" onPress={() => open('entry', { type: addType })}>
            Add
          </Button>
        ) : undefined
      }
    />
  )
}

const styles = StyleSheet.create({
  each: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 72,
    paddingHorizontal: 18,
    borderRadius: 24,
  },
})
