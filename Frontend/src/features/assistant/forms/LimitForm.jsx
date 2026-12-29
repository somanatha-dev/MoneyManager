import { useState } from 'react'
import { useApp } from '../../../app/context.js'
import { planCommand } from '../../../domain/commands.js'
import { budgetPlan } from '../../../domain/forecast.js'
import { effective, label, money, parseAmount, toInput } from '../../../domain/model.js'
import { Amount, Metric } from '../figures.jsx'
import { Confirm } from './Confirm.jsx'
import { useConfirm } from './useConfirm.js'

// Next month's limit, beside the one that counts now.
export function LimitForm({ proposal }) {
  const { db, today } = useApp()
  const form = useConfirm(proposal)
  const plan = budgetPlan(db, today)
  const { budget = plan.budget, fixed = plan.fixed } = proposal.draft
  const [limit, setLimit] = useState(toInput(budget))
  const [reserve, setReserve] = useState(toInput(fixed || null))
  const month = label(plan.month + '-01', { month: 'long', year: 'numeric' })
  const total = parseAmount(limit)
  const kept = reserve ? parseAmount(reserve) : 0
  const everyday = total != null && kept != null ? total - kept : null
  const gap = plan.salary && total != null ? plan.salary - total - plan.saving : null
  const change = (set) => (value) => {
    set(value)
    form.warn('')
  }
  function prepare() {
    if (total == null || kept == null) throw Error('Enter the limit, and what to keep for bills.')
    if (kept > total) throw Error('What you keep for bills has to fit into the limit.')
    const { fixedDay = null } = effective(db.plans, plan.month)
    const body = { plan: { since: plan.month, budget: total, fixed: kept, fixedDay } }
    return [
      body,
      `Your limit from ${label(plan.month + '-01', { month: 'long' })} is ${money(total)}.`,
      planCommand(body),
    ]
  }
  return (
    <div className="form ai-form">
      <div>
        <Metric label="Limit now" value={plan.current.budget} />
        <Metric label="Kept for bills now" value={plan.current.fixed} />
      </div>
      <h3 className="heading small">From {month}</h3>
      <Amount label="New limit" value={limit} change={change(setLimit)} />
      <Amount label="Kept for bills, inside the limit" value={reserve} change={change(setReserve)} placeholder="0" />
      <div>
        <Metric label="Bills scheduled that month" value={plan.bills.total} />
        {everyday != null && <Metric label="Left for everyday spending" value={everyday} />}
        {everyday > 0 && (
          <Metric label="That is, for each day" value={Math.round(everyday / plan.length / 100) * 100} />
        )}
        {plan.usual != null && (
          <Metric label="You usually spend, each day" value={Math.round(plan.usual / 100) * 100} />
        )}
        {plan.salary ? (
          <>
            <Metric label="Expected salary" value={plan.salary} />
            {plan.saving > 0 && <Metric label="Parts for your goals" value={plan.saving} />}
            {gap != null && (
              <Metric label={gap < 0 ? 'Missing from your salary' : 'Left from your salary'} value={Math.abs(gap)} />
            )}
          </>
        ) : (
          <p className="sub">No salary is planned, so what is left of it is not shown.</p>
        )}
      </div>
      <Confirm form={form} save={prepare} label="Save limit" />
    </div>
  )
}
