import { useState } from 'react'
import { Field, FieldRow, Form, Input } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { Text } from '@/components/Text'
import { addGoalCommand, editGoalCommand } from '@/domain/commands.js'
import { goalPlan } from '@/domain/forecast.js'
import { label, money, parseAmount, toInput, uid } from '@/domain/model.js'
import { useApp } from '@/state/app'
import type { Goal } from '@/types'
import { Amount, Highlight } from '../parts'
import type { ProposalOf } from '../types'
import { Confirm, useConfirm } from './useConfirm'

/** A new goal, or `goal` to change one. */
export function GoalForm({ proposal, goal }: { proposal?: ProposalOf<'goal'>; goal?: Goal }) {
  const { today } = useApp()
  const form = useConfirm(proposal)
  const [fields, setFields] = useState(() => {
    const { name = '', target = null, monthly = null, saved = 0 } = goal || proposal?.draft || {}
    return { name, target: toInput(target), monthly: toInput(monthly), saved: toInput(saved || null) }
  })
  const change = (key: keyof typeof fields) => (value: string) => {
    setFields({ ...fields, [key]: value })
    form.warn('')
  }
  const target = parseAmount(fields.target)
  const monthly = parseAmount(fields.monthly)
  const saved = fields.saved ? parseAmount(fields.saved) : 0
  const plan = target && monthly && saved != null ? goalPlan({ target, monthly, saved, last: goal?.last }, today) : null
  const end = plan && label(plan.finish + '-01', { month: 'long', year: 'numeric' })
  return (
    <Sheet
      title={goal ? 'Edit goal' : 'Savings goal'}
      footer={
        <Confirm
          form={form}
          label={goal ? 'Save changes' : 'Save goal'}
          save={() => {
            const name = fields.name.trim()
            if (!name) throw Error('Give the goal a name.')
            if (!target || !monthly) throw Error('Enter what you need, and what you can put aside each month.')
            if (saved == null) throw Error('Check what is already saved.')
            const body = { name, target, monthly, saved }
            if (goal) return [body, `${name} changed.`, editGoalCommand(goal.id, body)]
            return [body, `${name} is a goal now.`, addGoalCommand({ id: uid(), ...body })]
          }}
        />
      }
    >
      <Form>
        <Field label="Goal name">
          <Input
            label="Goal name"
            autoFocus={!fields.name}
            maxLength={60}
            placeholder="Laptop, trip, emergency"
            value={fields.name}
            change={change('name')}
          />
        </Field>
        <FieldRow>
          <Amount label="Target" value={fields.target} change={change('target')} />
          <Amount label="Monthly saving" value={fields.monthly} change={change('monthly')} />
        </FieldRow>
        <Amount label="Already saved" placeholder="0" value={fields.saved} change={change('saved')} />
        {plan && (
          <Highlight
            below={
              plan.count > 0
                ? `Until ${end}, with no interest.${plan.final !== monthly ? ` The last one is ${money(plan.final)}.` : ''}`
                : undefined
            }
          >
            {plan.count === 0 ? 'Already there' : plan.count === 1 ? '1 contribution' : `${plan.count} contributions`}
          </Highlight>
        )}
        <Text kind="sub">This keeps track of what you put aside. It does not move any money.</Text>
      </Form>
    </Sheet>
  )
}
