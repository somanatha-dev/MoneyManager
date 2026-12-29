import { useState, type ReactNode } from 'react'
import { View } from 'react-native'
import { TextButton } from '@/components/buttons'
import { Card, CardHead, RowItem, Tag, Tile } from '@/components/cards'
import { CategoryTile } from '@/components/entries'
import { Text } from '@/components/Text'
import { budgetPlan } from '@/domain/forecast.js'
import { datePart, label, money } from '@/domain/model.js'
import { observe } from '@/domain/observe.js'
import { suggestCategory } from '@/domain/suggest.js'
import { useApp, type Assist } from '@/state/app'
import { useConnected } from './connected'
import type { DescribeKind } from './Describe'
import { Goals } from './Goals'
import { Remark, Say, ToolButton, type ToolButtonProps } from './parts'
import { useSmallQuestion } from './useSmallQuestion'
import { whyNot } from './words.js'

// What the assistant adds to other screens. Everything here is worked out on the phone, except for the category
// that someone asks AI for.

type DescribeProps = Omit<ToolButtonProps, 'onPress'> & { view: DescribeKind }

export function DescribeButton({ view, ...look }: DescribeProps) {
  const { panel } = useConnected()
  return <ToolButton {...look} onPress={() => panel({ view })} />
}

/**
 * A category for words that were typed as "What was it for?". It is only offered. `found` are the categories that
 * the list offers already.
 */
export function Guess({ text: typed, found, choose }: Parameters<NonNullable<Assist['guess']>>[0]) {
  const { db } = useApp()
  const text = typed.trim()
  const local = suggestCategory(text, db)
  const { chats } = useConnected()
  const { look, reply, waiting, automatic } = useSmallQuestion({
    ...{ text, wanted: !local && !found.length },
    ask: chats.category,
  })
  const { cat, problem } = reply || {}
  const category = db.cats.find(({ id, archived }) => id === (local?.cat || cat) && !archived)
  if (category)
    return found.some(({ id }) => id === category.id) ? null : (
      <RowItem
        first
        lead={<CategoryTile cat={category} />}
        title={category.name}
        text={local ? local.source : 'Suggested by AI'}
        onPress={() => choose(category)}
        end={<Tag tone="good">Use it</Tag>}
      />
    )
  // Nobody asked, so only a match is worth a word.
  if (automatic && (waiting || cat === null)) return null
  const missed = !!problem || cat === null
  const told = local
    ? local.source
    : waiting
      ? 'Looking for a category…'
      : missed && (problem && problem !== 'invalid' ? whyNot(problem) : 'No clear match among your categories.')
  if (told)
    return (
      <Text kind="sub" accessibilityLiveRegion="polite">
        {told}
      </Text>
    )
  return (
    look && (
      <TextButton icon="spark" onPress={look}>
        Suggest with AI
      </TextButton>
    )
  )
}

/** The most useful thing to point out, or `children` when there is nothing. `repeats` is for payments that recur. */
export function Observation({ repeats, children }: { repeats?: boolean; children?: ReactNode }) {
  const { db, today, month, prefs } = useApp()
  const { settings, info, panel, chats } = useConnected()
  const [gone, setGone] = useState('')
  if (!info) return children
  if (repeats ? !settings.repeats : month !== datePart(today) || !prefs.showInsights || !settings.observe)
    return children
  const { dismissed } = info
  if (gone && dismissed.includes(gone))
    return (
      <TextButton
        onPress={() => {
          void chats.dismiss(gone, true)
          setGone('')
        }}
      >
        Suggestion dismissed. Undo
      </TextButton>
    )
  const item = observe(db, today, { dismissed, repeats: settings.repeats }).find(({ repeat }) => !repeats || repeat)
  if (!item) return children
  const { key, title, text, filter, before, question, repeat } = item
  return (
    <Remark
      icon={repeat ? 'repeat' : 'spark'}
      action={repeat ? 'Review repeat' : 'See why'}
      onPress={() =>
        panel(
          filter
            ? { view: 'rows', title, filter, then: before, question, repeat, about: text }
            : { view: 'ahead', about: text, question }
        )
      }
      dismiss={() => {
        void chats.dismiss(key)
        setGone(key)
      }}
    >
      <Say kind="sub" color="ink" parts={text} />
    </Remark>
  )
}

export function BillTools() {
  return (
    <View>
      <DescribeButton view="bills">Describe bills</DescribeButton>
      <Observation repeats />
    </View>
  )
}

export function PlanTools() {
  const { db, today } = useApp()
  const { active, panel } = useConnected()
  if (!active) return <Goals />
  const next = budgetPlan(db, today)
  const month = label(next.month + '-01', { month: 'long' })
  return (
    <View style={{ gap: 12 }}>
      <Goals />
      <Card>
        <CardHead title="Try a plan" />
        <RowItem
          first
          lead={<Tile icon="calendar" />}
          title="Next month’s limit"
          text={next.budget == null ? `Choose one for ${month}` : `${money(next.budget)} from ${month}`}
          arrow
          onPress={() => panel({ view: 'proposal', proposal: { kind: 'budget', draft: {} } })}
        />
        <RowItem
          lead={<Tile icon="wallet" />}
          title="Before payday"
          text="See what a purchase would leave"
          arrow
          onPress={() => panel({ view: 'purchase' })}
        />
        <DescribeButton view="setup">Set up from a sentence</DescribeButton>
      </Card>
    </View>
  )
}
