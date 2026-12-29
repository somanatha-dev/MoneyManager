import { useState } from 'react'
import { useApp } from '../../../app/context.js'
import { Field } from '../../../components/fields.jsx'
import { addGoalCommand, editGoalCommand } from '../../../domain/commands.js'
import { goalPlan } from '../../../domain/forecast.js'
import { label, money, parseAmount, toInput, uid } from '../../../domain/model.js'
import { Amount } from '../figures.jsx'
import { Confirm } from './Confirm.jsx'
import { useConfirm } from './useConfirm.js'

/** A new goal, or `goal` to change one. */
export function GoalForm({ proposal, goal }) {
  const { today } = useApp()
  const form = useConfirm(proposal)
  const [fields, setFields] = useState(() => {
    const { name, target, monthly, saved } = goal || proposal.draft
    return { name, target: toInput(target), monthly: toInput(monthly), saved: toInput(saved || null) }
  })
  const change = (key, value) => {
    setFields({ ...fields, [key]: value })
    form.warn('')
  }
  const [target, monthly] = [parseAmount(fields.target), parseAmount(fields.monthly)]
  const saved = fields.saved ? parseAmount(fields.saved) : 0
  const plan = target && monthly && saved != null && goalPlan({ target, monthly, saved, last: goal?.last }, today)
  function prepare() {
    const name = fields.name.trim()
    if (!name) throw Error('Give the goal a name.')
    if (!target || !monthly) throw Error('Enter what you need, and what you can put aside each month.')
    if (saved == null) throw Error('Check what is already saved.')
    const body = { name, target, monthly, saved }
    if (goal) return [body, `${name} changed.`, editGoalCommand(goal.id, body)]
    return [body, `${name} is a goal now.`, addGoalCommand({ id: uid(), ...body })]
  }
  return (
    <div className="form ai-form">
      <Field label="Goal name">
        <input
          data-focus={fields.name ? undefined : ''}
          value={fields.name}
          maxLength={60}
          placeholder="Laptop, trip, emergency"
          onChange={(event) => change('name', event.target.value)}
        />
      </Field>
      <div className="form-grid">
        <Amount label="Target" value={fields.target} change={(value) => change('target', value)} />
        <Amount label="Monthly saving" value={fields.monthly} change={(value) => change('monthly', value)} />
      </div>
      <Amount label="Already saved" placeholder="0" value={fields.saved} change={(value) => change('saved', value)} />
      {plan && (
        <div className="ai-highlight">
          <strong>
            {plan.count === 0 ? 'Already there' : plan.count === 1 ? '1 contribution' : `${plan.count} contributions`}
          </strong>
          {plan.count > 0 && (
            <p>
              Until {label(plan.finish + '-01', { month: 'long', year: 'numeric' })}, with no interest.
              {plan.final !== monthly && ` The last one is ${money(plan.final)}.`}
            </p>
          )}
        </div>
      )}
      <p className="sub">This keeps track of what you put aside. It does not move any money.</p>
      <Confirm form={form} save={prepare} label={goal ? 'Save changes' : 'Save goal'} />
    </div>
  )
}
