import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Button, Buttons, Links, TextButton } from '@/components/buttons'
import { Card, CardHead, Pair } from '@/components/cards'
import { Form, Message } from '@/components/fields'
import { Press } from '@/components/Press'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { deleteGoalCommand, editGoalCommand } from '@/domain/commands.js'
import { goalPlan, isReached } from '@/domain/forecast.js'
import { datePart, label, money, parseAmount, toInput } from '@/domain/model.js'
import { useApp } from '@/state/app'
import { useColors } from '@/theme/ThemeProvider'
import type { Goal } from '@/types'
import { useConnected } from './connected'
import { GoalForm } from './forms/GoalForm'
import { Amount } from './parts'
import { useChange } from './useChange'

const longMonth = (month: string) => label(month + '-01', { month: 'long', year: 'numeric' })

function Progress({ goal }: { goal: Goal }) {
  const { prefs } = useApp()
  const c = useColors()
  // How far a goal is would give hidden amounts away.
  const share = prefs.hidden ? 0 : Math.min(100, Math.round((goal.saved * 100) / goal.target))
  const color = isReached(goal) ? c.good : c.accent
  return (
    <View style={[styles.track, { backgroundColor: c.raisedMore }]}>
      <View style={[styles.bar, { width: `${share}%`, backgroundColor: color }]} />
    </View>
  )
}

function GoalRow({ goal }: { goal: Goal }) {
  const { today, fmt } = useApp()
  const { panel } = useConnected()
  const plan = goalPlan(goal, today)
  const text = goal.done
    ? 'Done'
    : isReached(goal) || !plan
      ? 'You have the whole amount'
      : `of ${fmt(goal.target)}, until ${longMonth(plan.finish)}` +
        (goal.last === datePart(today) ? ', this month’s part is in' : '')
  return (
    <Press
      label={`${goal.name}, ${fmt(goal.saved)}, ${text}`}
      shrink={1}
      onPress={() => panel({ view: 'goal', id: goal.id })}
      style={styles.goal}
    >
      <View style={styles.between}>
        <Text kind="name" style={styles.fill}>
          {goal.name}
        </Text>
        <Text kind="amount">{fmt(goal.saved)}</Text>
      </View>
      <Progress goal={goal} />
      <Text kind="sub">{text}</Text>
    </Press>
  )
}

/** Savings goals in Plan. The money stays part of the cash balance until it is spent. */
export function Goals() {
  const { goals = [] } = useApp().db
  const { panel } = useConnected()
  const sorted = [...goals].sort((a, b) => Number(isReached(a)) - Number(isReached(b)))
  return (
    <Card>
      <CardHead title="Savings goals">
        <TextButton
          icon="plus"
          label="New goal"
          onPress={() =>
            panel({ view: 'proposal', proposal: { kind: 'goal', draft: { name: '', target: null, monthly: null } } })
          }
        >
          New
        </TextButton>
      </CardHead>
      {!goals.length && <Text kind="sub">Name something you save for, and see how long it takes.</Text>}
      {sorted.map((goal) => (
        <GoalRow key={goal.id} goal={goal} />
      ))}
    </Card>
  )
}

function DeleteGoal({ goal, keep }: { goal: Goal; keep: () => void }) {
  const { close, error } = useApp()
  const change = useChange()
  return (
    <Sheet
      title="Delete goal"
      footer={
        <>
          <Message>{error}</Message>
          <Buttons>
            <Button grow onPress={keep}>
              Keep it
            </Button>
            <Button
              grow
              tone="danger"
              onPress={() => {
                if (change(deleteGoalCommand(goal.id), `${goal.name} deleted.`)) close()
              }}
            >
              Delete
            </Button>
          </Buttons>
        </>
      }
    >
      <Text>Delete “{goal.name}”? Your entries and your cash stay as they are.</Text>
    </Sheet>
  )
}

function PutAside({ goal, show }: { goal: Goal; show: (view: 'edit' | 'delete') => void }) {
  const { today, fmt, close, error } = useApp()
  const change = useChange()
  const [amount, setAmount] = useState(() =>
    toInput(Math.min(goal.monthly, Math.max(0, goal.target - goal.saved)) || goal.monthly)
  )
  const [problem, warn] = useState('')
  const plan = goalPlan(goal, today)
  function putAside() {
    const add = parseAmount(amount)
    if (!add) return warn('Enter how much you put aside.')
    warn('')
    if (change(editGoalCommand(goal.id, { add }), `${money(add)} put aside for ${goal.name}.`)) close()
  }
  return (
    <Sheet
      title={goal.name}
      footer={
        !goal.done && (
          <>
            <Message>{problem || error}</Message>
            <Button tone="primary" size="large" onPress={putAside}>
              Put aside
            </Button>
          </>
        )
      }
    >
      <Form>
        <View style={{ gap: 6 }}>
          <Text kind="figure">{fmt(goal.saved)}</Text>
          <Text kind="sub">of {fmt(goal.target)}</Text>
          <Progress goal={goal} />
        </View>
        <View>
          {!isReached(goal) && plan && (
            <>
              <Pair name="Still to save" value={fmt(plan.rest)} />
              <Pair
                name={`At ${fmt(goal.monthly)} a month`}
                value={plan.count === 1 ? '1 month' : `${plan.count} months`}
              />
              <Pair name="Done in" value={longMonth(plan.finish)} />
            </>
          )}
          {goal.last && <Pair name="Last part" value={longMonth(goal.last)} />}
        </View>
        {!goal.done && (
          <>
            {goal.last === datePart(today) && <Text kind="sub">You already put something aside this month.</Text>}
            <Amount
              label="Put aside"
              value={amount}
              change={(value) => {
                setAmount(value)
                warn('')
              }}
            />
            <Text kind="sub">This only keeps count. The money stays in your cash balance until you spend it.</Text>
          </>
        )}
        <Links>
          <TextButton onPress={() => show('edit')}>Edit</TextButton>
          <TextButton
            onPress={() =>
              change(
                editGoalCommand(goal.id, { done: !goal.done }),
                goal.done ? `${goal.name} is open again.` : `${goal.name} is done.`
              )
            }
          >
            {goal.done ? 'Open again' : 'Mark as done'}
          </TextButton>
          <TextButton onPress={() => show('delete')}>Delete</TextButton>
        </Links>
      </Form>
    </Sheet>
  )
}

export function GoalSheet({ id }: { id: string }) {
  const goal = useApp().db.goals?.find((item) => item.id === id)
  const [view, show] = useState<'' | 'edit' | 'delete'>('')
  if (!goal)
    return (
      <Sheet title="Savings goal">
        <Text>This goal is no longer here.</Text>
      </Sheet>
    )
  if (view === 'edit') return <GoalForm goal={goal} />
  if (view === 'delete') return <DeleteGoal goal={goal} keep={() => show('')} />
  return <PutAside goal={goal} show={show} />
}

const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  between: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  goal: { gap: 8, paddingVertical: 12 },
  track: { height: 10, borderRadius: 5, overflow: 'hidden' },
  bar: { height: 10, borderRadius: 5 },
})
