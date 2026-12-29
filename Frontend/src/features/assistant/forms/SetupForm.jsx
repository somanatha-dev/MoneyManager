import { useState } from 'react'
import { useApp } from '../../../app/context.js'
import { Field } from '../../../components/fields.jsx'
import { planCommand } from '../../../domain/commands.js'
import { planMonth } from '../../../domain/describe.js'
import { effective, label, money, parseAmount } from '../../../domain/model.js'
import { Amount, Metric } from '../figures.jsx'
import { Confirm } from './Confirm.jsx'
import { useConfirm } from './useConfirm.js'

// A starting plan from a sentence. Whatever stays empty is not changed.
export function SetupForm({ proposal }) {
  const { db, today, assist } = useApp()
  const form = useConfirm(proposal)
  const { saving = '', ...said } = proposal.draft
  const [fields, setFields] = useState({ salary: '', payday: '', limit: '', reserve: '', ...said })
  const month = planMonth(db, today)
  const rate = effective(db.rates, month)
  const plan = effective(db.plans, month)
  const change = (key) => (value) => {
    setFields({ ...fields, [key]: value })
    form.warn('')
  }
  const number = (key) => (fields[key] ? parseAmount(fields[key]) : null)
  const [salary, limit, reserve] = ['salary', 'limit', 'reserve'].map(number)
  const wish = saving ? parseAmount(saving) : 0
  function prepare() {
    const wrong = ['salary', 'limit', 'reserve'].some((key) => fields[key] && number(key) == null)
    const payday = fields.payday ? Number(fields.payday) : rate.payday || 1
    if (wrong || !Number.isInteger(payday) || payday < 1 || payday > 31)
      throw Error('Check the amounts and the day of your salary.')
    if (salary == null && limit == null && reserve == null) throw Error('Fill in at least one amount.')
    if (reserve != null && limit == null && plan.budget == null)
      throw Error('Enter a limit too, because what you keep for bills is a part of it.')
    const budget = limit ?? plan.budget ?? null
    const fixed = reserve ?? plan.fixed ?? 0
    if (budget != null && fixed > budget) throw Error('What you keep for bills has to fit into the limit.')
    const body = {
      ...(salary != null && { rate: { since: month, salary, payday } }),
      ...((limit != null || reserve != null) && {
        plan: { since: month, budget, fixed, fixedDay: plan.fixedDay ?? null },
      }),
    }
    return [body, `Your plan from ${label(month + '-01', { month: 'long' })} is saved.`, planCommand(body)]
  }
  return (
    <div className="form ai-form">
      <p>
        From {label(month + '-01', { month: 'long', year: 'numeric' })}. Empty fields stay as they are. This does not
        record a salary, a payment or your cash.
      </p>
      <div className="form-grid">
        <Amount label="Monthly salary" value={fields.salary} change={change('salary')} />
        <Field label="Payday">
          <input
            type="number"
            min="1"
            max="31"
            placeholder={String(rate.payday || 1)}
            value={fields.payday}
            onChange={(event) => change('payday')(event.target.value)}
          />
        </Field>
      </div>
      <Amount label="Spending limit for a month" value={fields.limit} change={change('limit')} />
      <Amount label="Kept for bills, inside the limit" value={fields.reserve} change={change('reserve')} />
      {salary > 0 && limit > 0 && (
        <div>
          <Metric label="Left from your salary" value={salary - limit} />
          {wish > 0 && <Metric label="You want to save" value={wish} />}
        </div>
      )}
      {wish > 0 && salary > 0 && limit > 0 && salary - limit < wish && (
        <p>
          That is {money(wish - (salary - limit))} less than you want to save. A lower limit would make room for it.
        </p>
      )}
      {wish > 0 && (
        <button
          type="button"
          className="text-button"
          onClick={() =>
            assist.panel('proposal', {
              proposal: { kind: 'goal', draft: { name: '', target: null, monthly: wish, saved: 0 } },
            })
          }
        >
          Make a savings goal
        </button>
      )}
      <Confirm form={form} save={prepare} label="Save plan" />
    </div>
  )
}
