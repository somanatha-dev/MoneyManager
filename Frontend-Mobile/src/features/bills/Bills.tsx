import { useRef, useState, type ComponentRef } from 'react'
import { StyleSheet, View, type ScrollView } from 'react-native'
import Animated from 'react-native-reanimated'
import { Backdrop } from '@/components/Backdrop'
import { IconButton } from '@/components/buttons'
import { Note } from '@/components/cards'
import { Segments } from '@/components/controls'
import { FindField } from '@/components/fields'
import { Page, PageHead, Warning } from '@/components/Page'
import { Text } from '@/components/Text'
import { nextPayday } from '@/domain/allowance.js'
import { billCards } from '@/domain/billCards.js'
import { advance, datePart, label, lastDay, sum } from '@/domain/model.js'
import { useCloseWithTab } from '@/lib/useCloseWithTab'
import { useApp, type AppState } from '@/state/app'
import { appear } from '@/theme/motion'
import { HeroColors, PaperColors, useColors, useTheme } from '@/theme/ThemeProvider'
import { useLayout } from '@/theme/useLayout'
import type { BillCard } from '@/types'
import { BillStack, stackHeight, StackDots } from './BillStack'
import { Paid, Schedules, Upcoming } from './lists'
import { NextWeeks } from './NextWeeks'
import { useBillStack, type BillStackState } from './useBillStack'

const tabs = ['Upcoming', 'Paid', 'Schedules'] as const
const lists = { Upcoming, Paid, Schedules }
/** How far the stack hangs over the white part below it. */
const overlap = 46
const count = (n: number, one: string, many = one + 's') => `${n === 1 ? 'One' : n} ${n === 1 ? one : many}`

function summaryLines({ db, items, today, fmt }: AppState) {
  const payday = nextPayday(db, today)
  const until = payday || lastDay(datePart(today))
  const late = items.filter((item) => item.due < today)
  const before = items.filter((item) => item.due >= today && item.due <= until)
  const when = payday ? 'before payday' : 'this month'
  const month = advance(datePart(today), 1)
  const next = items.filter((item) => datePart(item.due) === month)
  const unknown = next.filter((item) => !item.amount)
  const known = next.map((item) => ({ amount: item.amount || 0 }))
  return {
    title: late.length
      ? count(late.length, 'bill') + ' late'
      : before.length
        ? `${count(before.length, 'bill')} left ${when}`
        : `Nothing left ${when}`,
    text: next.length
      ? `${label(month, { month: 'long' })} needs about ${fmt(sum(known))}${
          unknown.length ? `, plus ${unknown.map((item) => item.b.name).join(' and ')}` : ''
        }.`
      : 'Nothing is scheduled for next month.',
  }
}

function HeroTop({ stack, width }: { stack: BillStackState; width: number }) {
  const { open } = useApp()
  return (
    <HeroColors>
      <PageHead title="Bills" back="Plan" plain>
        <IconButton icon="plus" label="Add a bill" filled onPress={() => open('addBill')} style={styles.add} />
      </PageHead>
      <View style={{ height: 14 }} />
      <BillStack stack={stack} width={width} />
    </HeroColors>
  )
}

type PaperProps = { cards: BillCard[]; stack: BillStackState; toTop: () => void; top?: number }

function BillsPaper({ cards, stack, toTop, top }: PaperProps) {
  const app = useApp()
  const { card } = useColors()
  const { columns, gutter, dockSpace } = useLayout()
  const [tab, setTab] = useState<(typeof tabs)[number]>(tabs[0])
  const [search, setSearch] = useState('')
  const { title, text } = summaryLines(app)
  const match = (name: string) => name.toLowerCase().includes(search.trim().toLowerCase())
  const many = app.db.bills.length > 5 || app.db.rows.filter((row) => row.bill).length > 5
  const List = lists[tab]
  const panel = columns === 2
  return (
    <View
      style={[
        styles.paper,
        { backgroundColor: card },
        panel
          ? styles.paperPanel
          : { paddingHorizontal: gutter + 10, paddingTop: overlap + 14, paddingBottom: dockSpace },
        !panel && { marginTop: top },
      ]}
    >
      <View style={{ marginLeft: -14 }}>
        <StackDots cards={cards} stack={stack} />
      </View>
      <Text kind="headline" accessibilityRole="header" style={{ marginTop: 6 }}>
        {title}
      </Text>
      <Text color="muted" style={styles.lede}>
        {text}
      </Text>
      <Warning />
      <Segments label="Which bills" values={tabs} value={tab} select={setTab} />
      {many && (
        <View style={{ marginTop: 12 }}>
          <FindField label="Find a bill" value={search} change={setSearch} />
        </View>
      )}
      {app.assist?.bills}
      <Animated.View key={tab} entering={appear} style={{ marginTop: 8, marginBottom: 20 }}>
        <List
          match={match}
          bring={(group) => {
            stack.bring(group)
            toTop()
          }}
        />
      </Animated.View>
      <Note icon="info">This only records payments. It never moves money.</Note>
    </View>
  )
}

export function Bills() {
  useCloseWithTab('plan')
  const { db, items } = useApp()
  const { hero } = useTheme()
  const { width, insets, columns, gutter, wide, narrow } = useLayout()
  const page = useRef<ComponentRef<typeof ScrollView>>(null)
  const cards = billCards(db, items)
  const stack = useBillStack(cards)
  const toTop = () => page.current?.scrollTo({ y: 0, animated: true })
  const paper = (top?: number) => (
    <PaperColors>
      <BillsPaper {...{ cards, stack, toTop, top }} />
    </PaperColors>
  )
  if (columns === 2)
    return (
      <Page ref={page}>
        <View style={styles.columns}>
          <View style={[styles.panel, { backgroundColor: hero.solid }]}>
            <View style={[StyleSheet.absoluteFill, styles.panelClip]}>
              <Backdrop colours={hero.backdrop} />
            </View>
            <HeroTop stack={stack} width={348} />
          </View>
          <View style={styles.fill}>{paper()}</View>
        </View>
        {wide && <NextWeeks />}
      </Page>
    )
  // The cards hang over the white part, so they are drawn last and keep their full height for touches.
  const edge = insets.top + 60 + 14 + stackHeight - overlap
  return (
    <Page
      ref={page}
      paperTop={edge}
      paper={
        <View style={styles.grow}>
          <View style={[styles.ground, { height: edge + 34, backgroundColor: hero.solid }]}>
            <Backdrop colours={hero.backdrop} />
          </View>
          {paper(edge)}
          <View pointerEvents="box-none" style={[styles.over, { paddingTop: insets.top, paddingHorizontal: gutter }]}>
            <HeroTop stack={stack} width={Math.min(460, width - gutter * 2) - (narrow ? 0 : 6)} />
          </View>
        </View>
      }
    />
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, marginTop: 12 },
  grow: { flexGrow: 1 },
  ground: { position: 'absolute', top: 0, left: 0, right: 0 },
  over: { position: 'absolute', top: 0, left: 0, right: 0 },
  panel: { width: 372, padding: 8, paddingBottom: 48, borderRadius: 36 },
  panelClip: { borderRadius: 36, overflow: 'hidden' },
  add: { marginRight: 6 },
  paper: { flexGrow: 1, borderTopLeftRadius: 32, borderTopRightRadius: 32 },
  paperPanel: { padding: 22, paddingTop: 14, borderRadius: 36 },
  lede: { marginTop: 6, marginBottom: 20 },
})
