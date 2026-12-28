import { planCommand } from '../../domain/commands.js'
import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { AmountInput, Field, FormError } from '../../components/fields.jsx'
import { datePart, effective, label, parseAmount, toInput, upsert } from '../../domain/model.js'

const isDay = (text) => /^\d+$/.test(text) && +text >= 1 && +text <= 31

// One form for the salary, the limit and the starting cash. "setup" shows all three.
export function PlanForm({ modal }) {
  const { db, month, today, save, close, error } = useApp()
  const setup = modal.kind === 'setup'
  const [asksSalary, asksBudget, asksOpening] = ['salary', 'budget', 'opening'].map(
    (part) => setup || modal.kind === part
  )
  const rate = effective(db.rates, month)
  const plan = effective(db.plans, month)
  const [since, setSince] = useState(month)
  const [pay, setPay] = useState(toInput(rate.salary))
  const [payday, setPayday] = useState(String(rate.payday || 1))
  const [limit, setLimit] = useState(toInput(modal.limit ?? plan.budget))
  const [fixed, setFixed] = useState(toInput(plan.fixed))
  const [fixedDay, setFixedDay] = useState(String(plan.fixedDay || ''))
  const [cash, setCash] = useState(toInput(db.opening))
  const [included, setIncluded] = useState(!!db.included)
  const [start, setStart] = useState(db.start)
  const [message, setMessage] = useState('')

  async function submit(event) {
    event.preventDefault()
    const salary = pay ? parseAmount(pay) : 0
    const budget = limit ? parseAmount(limit) : null
    const reserve = fixed ? parseAmount(fixed) : 0
    const opening = cash ? parseAmount(cash.replace(/^-/, '')) : 0
    if (
      (asksSalary && (salary === null || !isDay(payday))) ||
      (asksBudget && ((limit && budget === null) || reserve === null || (fixedDay && !isDay(fixedDay)))) ||
      (asksOpening && opening === null)
    )
      return setMessage('Check the amounts and days. Amounts can have up to two decimal places.')
    if ((asksSalary || asksBudget) && !since) return setMessage('Choose the month it starts.')
    if (asksOpening && (!start || start > today || db.rows.some((row) => row.date < start)))
      return setMessage('Choose a start on or before your first entry.')

    const next = { ...db }
    if (asksSalary) next.rates = upsert(db.rates, { since, salary, payday: +payday })
    if (asksBudget)
      next.plans = upsert(db.plans, { since, budget, fixed: reserve, fixedDay: fixedDay ? +fixedDay : null })
    if (asksOpening) {
      const salaryMonth = db.included || datePart(start)
      if (included && db.rows.some((row) => row.type === 'salary' && datePart(row.date) === salaryMonth))
        return setMessage('That month’s salary is already an entry. Change that entry first.')
      next.opening = cash.startsWith('-') ? -opening : opening
      next.included = included ? salaryMonth : null
      next.start = start
    }
    const command = planCommand({
      opening: asksOpening && next,
      plan: asksBudget ? next.plans.at(-1) : undefined,
      rate: asksSalary ? next.rates.at(-1) : undefined,
    })
    if (await save(next, 'Your plan is saved.', command)) close()
  }

  return (
    <form className="form" noValidate onSubmit={submit}>
      {asksSalary && (
        <div className="form-grid">
          <Field label="Monthly salary">
            <AmountInput label="Monthly salary" value={pay} change={setPay} />
          </Field>
          <Field label="Payday">
            <input
              type="number"
              min="1"
              max="31"
              value={payday}
              onChange={(event) => setPayday(event.target.value)}
            />
          </Field>
        </div>
      )}
      {asksBudget && (
        <>
          <Field label="Spending limit for a month" hint="Leave it empty for no limit.">
            <AmountInput label="Spending limit" value={limit} change={setLimit} />
          </Field>
          <div className="form-grid">
            <Field label="Kept for bills">
              <AmountInput label="Kept for bills" value={fixed} change={setFixed} placeholder="0" />
            </Field>
            <Field label="Bills paid by day">
              <input
                type="number"
                min="1"
                max="31"
                placeholder="Any day"
                value={fixedDay}
                onChange={(event) => setFixedDay(event.target.value)}
              />
            </Field>
          </div>
        </>
      )}
      {(asksSalary || asksBudget) && (
        <Field label="Starting from" hint="Earlier months keep what they had.">
          <input type="month" value={since} onChange={(event) => setSince(event.target.value)} />
        </Field>
      )}
      {asksOpening && (
        <>
          <div className="form-grid">
            <Field label="Cash at the start" hint="Use a minus if you were short.">
              <AmountInput label="Cash at the start" value={cash} change={setCash} />
            </Field>
            <Field label="Tracking since">
              <input type="date" max={today} value={start} onChange={(event) => setStart(event.target.value)} />
            </Field>
          </div>
          <label className="checkbox">
            <input type="checkbox" checked={included} onChange={(event) => setIncluded(event.target.checked)} />
            It already has the salary for{' '}
            {label((db.included || datePart(start) || month) + '-01', { month: 'long', year: 'numeric' })}
          </label>
        </>
      )}
      <FormError>{message || error}</FormError>
      <button className="btn primary large">Save</button>
    </form>
  )
}
