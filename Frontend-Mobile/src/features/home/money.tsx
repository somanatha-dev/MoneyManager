import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { TextButton } from '@/components/buttons'
import { Between, RowItem, Standout, Strip, Tile } from '@/components/cards'
import { Ruler, Swatch } from '@/components/charts/parts'
import { CategoryTile, Entries } from '@/components/entries'
import { Icon } from '@/components/Icon'
import { Text } from '@/components/Text'
import { categoryLook, rankCategories } from '@/domain/categories.js'
import { advance, datePart, dayOf, label, ratio, sum } from '@/domain/model.js'
import { useApp } from '@/state/app'
import type { SheetKind } from '@/state/sheets'
import { useColors } from '@/theme/ThemeProvider'
import { display } from '@/theme/type'
import { useLayout } from '@/theme/useLayout'
import type { Allowance, BillItem, Category, Row } from '@/types'

const Card = ({ children, strip }: { children: ReactNode; strip: ReactNode }) => (
  <Standout ground="paper" strip={strip}>
    {children}
  </Standout>
)

function QuickPicture({ cat }: { cat: Category }) {
  const { icon, tint } = categoryLook(cat)
  const { strip } = useColors()
  return (
    <View>
      <Tile icon={icon} tone={'tint-' + tint} size={34} iconSize={19} weight={2} />
      <View style={[styles.plus, { backgroundColor: strip.ink }]}>
        <Icon name="plus" size={11} weight={3.4} color={strip.button} />
      </View>
    </View>
  )
}

/** The categories with the most entries. One tap opens Add with the category already chosen. */
function CategoryStrip() {
  const { db, add } = useApp()
  const { narrow } = useLayout()
  return (
    <Strip
      tall
      label="Add to a category"
      buttons={rankCategories(db)
        .slice(0, narrow ? 3 : 4)
        .map((cat) => ({
          key: cat.id,
          title: cat.name,
          label: 'Add ' + cat.name + ' spending',
          picture: <QuickPicture cat={cat} />,
          onPress: () => add({ cat: cat.id }),
        }))}
    />
  )
}

function keptLabel(bills: BillItem[]) {
  const [only] = bills
  return bills.length === 1 && only.b.name.length <= 10 ? 'Kept for ' + only.b.name : 'Kept for bills'
}

type Figure = [name: string, value: number, color: string]

function Figures({ figures }: { figures: Figure[] }) {
  const { fmt } = useApp()
  const { narrow, columns, wide } = useLayout()
  const size = narrow ? 17.5 : columns === 2 && !wide ? 19 : 23
  const last = figures.length - 1
  return (
    <View style={styles.figures}>
      {figures.map(([name, value, color], i) => (
        <View key={name} style={[styles.figure, i === last && styles.last, i > 0 && i < last && styles.middle]}>
          <View style={styles.name}>
            <Swatch color={color} />
            <Text kind="small" tight numberOfLines={1}>
              {name}
            </Text>
          </View>
          <Text tight numberOfLines={1} adjustsFontSizeToFit style={display(size, -0.04)}>
            {fmt(value)}
          </Text>
        </View>
      ))}
    </View>
  )
}

function MoneyFigures({ share, current }: { share: Allowance | null; current: boolean }) {
  const { data, fmt, prefs, open } = useApp()
  const { flow, danger } = useColors()
  const limit = data.budget
  const left = data.left ?? 0
  const figures: Figure[] = share
    ? [
        ['Spent', data.expense, flow.spent],
        [keptLabel(share.bills), share.kept, flow.invested],
        ['Free', share.isShort ? share.money!.free : Math.max(0, share.free), flow.left],
      ]
    : limit != null
      ? [
          ['Spent', data.expense, flow.spent],
          [left < 0 ? 'Over' : 'Left', Math.abs(left), left < 0 ? danger : flow.left],
        ]
      : [
          ['Bills', data.fixed, flow.invested],
          ['Everyday', data.everyday, flow.spent],
        ]
  return (
    <>
      <Figures figures={figures} />
      <Ruler hidden={prefs.hidden} parts={figures.map(([key, value, color]) => ({ key, value, color }))} />
      <Between style={styles.foot}>
        <Text kind="sub" style={styles.fill}>
          {prefs.hidden
            ? 'Amounts are hidden'
            : share?.isShort
              ? 'Your money decides, not your limit'
              : limit != null
                ? `${Math.round(ratio(data.expense, limit))}% of ${fmt(limit)} used`
                : 'No spending limit yet'}
        </Text>
        <TextButton after="right" onPress={() => open(limit == null ? 'budget' : 'budgetDetail')}>
          {limit == null ? 'Set a limit' : current ? 'How it works' : 'Details'}
        </TextButton>
      </Between>
    </>
  )
}

export function MoneyCard(props: { share: Allowance | null; current: boolean }) {
  return (
    <Card strip={<CategoryStrip />}>
      <MoneyFigures {...props} />
    </Card>
  )
}

/** Spending has passed the limit: say what happened and offer two ways on. */
export function OverLimit({ share, accept }: { share: Allowance; accept: () => void }) {
  const { db, data, today, fmt, open, prefs } = useApp()
  const spentToday = sum(db.rows.filter((row) => row.type === 'expense' && row.date === today))
  const suddenly = share.free + spentToday >= 0
  const step = 50000
  const raised = Math.ceil((share.budget - share.free + 1) / step) * step
  const nextMonth = dayOf(advance(datePart(today), 1), 1)
  return (
    <Card
      strip={
        <Strip
          label="What next"
          buttons={[
            { title: 'Leave it', text: 'start fresh on ' + label(nextMonth), onPress: accept },
            { title: 'Raise limit', text: 'to ' + fmt(raised), onPress: () => open('budget', { limit: raised }) },
          ]}
        />
      }
    >
      <Text kind="heading">{suddenly ? 'One big day did it' : 'You’re past your limit'}</Text>
      <Text kind="sub" style={styles.gap}>
        {suddenly ? 'You were on track until today. ' : ''}You have {fmt(data.cash)} in cash.
      </Text>
      <OverRuler share={share} hidden={prefs.hidden} />
      <Between style={styles.over}>
        <Text kind="sub">Limit {fmt(share.budget)}</Text>
        <Text kind="button" color="danger">
          {fmt(-share.free)} over
        </Text>
      </Between>
    </Card>
  )
}
function OverRuler({ share, hidden }: { share: Allowance; hidden: boolean }) {
  const { flow, danger } = useColors()
  return (
    <Ruler
      hidden={hidden}
      parts={[
        { key: 'limit', value: share.budget, color: flow.spent },
        { key: 'over', value: -share.free, color: danger },
      ]}
    />
  )
}

type PeekProps = { day: string; rows: Row[]; index: number; pick: (index: number | null) => void }

/** While a day is picked on the dial, this card shows it. */
export function DayPeek({ day, rows, index, pick }: PeekProps) {
  const { today, open, add, month } = useApp()
  const last = day >= today || datePart(day) !== month
  const next = () => pick(last || day === today ? null : index + 1)
  return (
    <Card
      strip={
        <Strip
          label={label(day)}
          buttons={[
            { title: 'Day before', disabled: index === 0, onPress: () => pick(index - 1) },
            { title: 'Open day', onPress: () => open('review', { date: day }) },
            { title: 'Add here', onPress: () => add({ date: day }) },
            { key: 'next', title: last ? 'Done' : 'Day after', onPress: next },
          ]}
        />
      }
    >
      {rows.length ? (
        <>
          <Entries rows={rows.slice(0, 2)} />
          {rows.length > 2 && <Text kind="sub">and {rows.length - 2} more</Text>}
        </>
      ) : (
        <RowItem
          first
          lead={<CategoryTile />}
          title="Nothing spent"
          text={label(day, { weekday: 'long', day: 'numeric', month: 'long' })}
        />
      )}
    </Card>
  )
}

const steps: [icon: string, title: string, text: string, kind: SheetKind & ('opening' | 'salary' | 'budget')][] = [
  ['wallet', 'Cash you have now', 'What you can spend today', 'opening'],
  ['in', 'Monthly salary', 'And the day it arrives', 'salary'],
  ['target', 'Spending limit', 'What you want to stay under', 'budget'],
]
export function FirstSteps() {
  const { open, add } = useApp()
  return (
    <Card
      strip={
        <Strip
          label="Other ways to start"
          buttons={[
            { title: 'Add an expense', onPress: () => add() },
            { title: 'Restore a backup', onPress: () => open('backup') },
          ]}
        />
      }
    >
      <Text kind="heading">Three numbers and you’re set</Text>
      {steps.map(([icon, title, text, kind], index) => (
        <RowItem
          key={kind}
          first={!index}
          arrow
          lead={<Tile icon={icon} tone={index ? 'plain' : 'accent'} />}
          {...{ title, text }}
          onPress={() => open(kind)}
        />
      ))}
    </Card>
  )
}

const styles = StyleSheet.create({
  plus: {
    position: 'absolute',
    right: -6,
    bottom: -4,
    width: 17,
    height: 17,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fill: { flex: 1 },
  figures: { flexDirection: 'row', justifyContent: 'space-between', gap: 10, marginBottom: 16 },
  figure: { gap: 1 },
  // Only the long name in the middle gives way, never an amount.
  middle: { flexShrink: 1, minWidth: 0 },
  last: { alignItems: 'flex-end' },
  name: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  foot: { marginTop: 6, marginBottom: -8 },
  gap: { marginTop: 2, marginBottom: 16 },
  over: { marginTop: 10 },
})
