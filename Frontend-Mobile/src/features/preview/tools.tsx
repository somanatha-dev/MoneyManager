import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { IconButton, Links, TextButton } from '@/components/buttons'
import { Card, CardHead, Insight, RowItem, Tile } from '@/components/cards'
import { Text } from '@/components/Text'
import { effective, money, summary, uid } from '@/domain/model.js'
import type { Category, Row } from '@/types'
import { findInsights } from './insights.js'
import { DescribeButton } from './parts'
import { keyword, month, next, projection, start, suggestion, today } from './sample.js'
import type { ProposalKind } from './types'
import { usePreview } from './usePreview'

// What the assistant adds to the app's own screens.

type SuggestionProps = { note: string; cat: string; select: (cat: Category) => void }

/** Suggests a category for the note, and offers to remember a correction. */
export function Suggestion({ note, cat, select }: SuggestionProps) {
  const { rules, setRules, db } = usePreview()
  const [result, setResult] = useState<{ note: string; hint: ReturnType<typeof suggestion> } | null>(null)
  const term = keyword(note)
  useEffect(() => {
    if (!term) return
    const timer = setTimeout(() => setResult({ note, hint: suggestion(note, db, rules) }), 300)
    return () => clearTimeout(timer)
  }, [note, term, db, rules])
  const hint = result?.note === note ? result.hint : null
  const category = db.cats.find((item) => item.id === hint?.cat)
  if (!term || !hint || !category || cat === category.id) return null
  return (
    <Insight
      end={
        cat ? (
          <TextButton label={'Remember for ' + term} onPress={() => setRules({ ...rules, [term]: cat })}>
            Remember mine
          </TextButton>
        ) : (
          <TextButton onPress={() => select(category)}>{'Use ' + category.name}</TextButton>
        )
      }
    >
      <Text kind="name">{category.name}</Text>
      <Text kind="small">{hint.source}</Text>
    </Insight>
  )
}

/** The most useful thing to notice, on Home or on Bills. */
export function Observation({ bill = false }: { bill?: boolean }) {
  const { db, items, month: shown, prefs, options, dismissed, dismiss, panel } = usePreview()
  const [undo, setUndo] = useState('')
  if (!bill && (!prefs.showInsights || !options.insights || shown !== month)) return null
  if (undo && dismissed.includes(undo))
    return (
      <TextButton
        onPress={() => {
          dismiss(dismissed.filter((id) => id !== undo))
          setUndo('')
        }}
      >
        Suggestion dismissed. Undo
      </TextButton>
    )
  const found = findInsights(db, items, options.recurring).find(
    ({ id }) => (!bill || id === 'repeat') && !dismissed.includes(id)
  )
  if (!found) return null
  return (
    <Insight
      icon={bill ? 'repeat' : 'spark'}
      end={
        <IconButton
          icon="close"
          size={18}
          label="Dismiss suggestion"
          style={{ marginRight: -10 }}
          onPress={() => {
            dismiss([...dismissed, found.id])
            setUndo(found.id)
          }}
        />
      }
    >
      <Text kind="sub" color="ink">
        {found.text}
      </Text>
      <TextButton
        onPress={() =>
          panel({
            view: 'rows',
            ...found,
            title: found.id === 'repeat' ? 'Possible repeat' : 'Behind this change',
            observation: true,
          })
        }
      >
        {bill ? 'Review repeat' : 'See why'}
      </TextButton>
    </Insight>
  )
}

export function BillTools() {
  return (
    <View>
      <DescribeButton view="bills">Describe bills</DescribeButton>
      <Observation bill />
    </View>
  )
}

export function ActivityTools({ rows, from, to }: { rows: Row[]; from: string; to: string }) {
  const { askAbout } = usePreview()
  return (
    <TextButton icon="spark" onPress={() => askAbout('Activity', rows, from, to)}>
      Ask about these entries
    </TextButton>
  )
}

export function ReportTools({ period, rows }: { period: { from: string; to: string }; rows: Row[] }) {
  const { askAbout, panel } = usePreview()
  return (
    <Links>
      <TextButton onPress={() => askAbout('Spending', rows, period.from, period.to)}>Explain this spending</TextButton>
      <TextButton onPress={() => panel({ view: 'review', to: period.to })}>Monthly review</TextButton>
    </Links>
  )
}

export function PlanTools() {
  const { db, panel } = usePreview()
  const { budget } = effective(db.plans, next)
  const { scenario, setup, goals = [] } = db
  const after = scenario && projection(db, summary(db, start, today).cash, scenario.price, scenario.saving)
  const purchase = scenario && { amount: String(scenario.price / 100), saving: String(scenario.saving / 100) }
  const choices: [kind: ProposalKind, icon: string, title: string, text: string][] = [
    ['budget', 'calendar', 'Next month’s budget', budget == null ? 'Set a January limit' : money(budget) + ' limit'],
    ['goal', 'target', 'New savings goal', 'Estimate monthly contributions'],
    [
      'purchase',
      'wallet',
      'Before payday',
      after ? `${money(after.left)} left after ${money(scenario.price)}` : 'Check a purchase',
    ],
  ]
  return (
    <Card>
      <CardHead title="Try a plan" />
      {choices.map(([kind, icon, title, text], i) => (
        <RowItem
          key={kind}
          first={!i}
          lead={<Tile icon={icon} />}
          title={title}
          text={text}
          arrow
          onPress={() =>
            panel({ view: 'proposal', id: uid(), proposal: { kind, ...(kind === 'purchase' ? purchase : null) } })
          }
        />
      ))}
      {goals.map((goal) => (
        <Text key={goal.id} kind="sub" style={{ paddingVertical: 8 }}>
          {`${goal.title}: ${money(goal.saved)} of ${money(goal.target)}, ${money(goal.payment)} monthly, ${Math.ceil(
            (goal.target - goal.saved) / goal.payment
          )} contributions`}
        </Text>
      ))}
      {setup && (
        <Text kind="sub" style={{ paddingVertical: 8 }}>
          {'January: ' +
            Object.entries(setup)
              .flatMap(([name, value]) => (value == null ? [] : `${name} ${money(value)}`))
              .join(', ')}
        </Text>
      )}
      <DescribeButton view="setup">Set up from a sentence</DescribeButton>
    </Card>
  )
}
