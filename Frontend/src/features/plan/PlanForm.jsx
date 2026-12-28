import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { AmountInput, Field, FormError } from '../../components/fields.jsx'
import { datePart, effective, parseAmount, toInput, upsert } from '../../domain/model.js'

export function PlanForm({ kind }) {
  const { db, month, today, save, close, error } = useApp()
  const setup = kind === 'setup'
  const salary = kind === 'salary' || setup
  const budget = kind === 'budget' || setup
  const opening = kind === 'opening' || setup
  const [since, setSince] = useState(month)
  const rate = effective(db.rates, month)
  const plan = effective(db.plans, month)
  const [pay, setPay] = useState(toInput(rate.salary))
  const [payday, setPayday] = useState(String(rate.payday || 1))
  const [limit, setLimit] = useState(toInput(plan.budget))
  const [fixed, setFixed] = useState(toInput(plan.fixed))
  const [fixedDay, setFixedDay] = useState(plan.fixedDay || '')
  const [cash, setCash] = useState(toInput(db.opening))
  const [included, check] = useState(!!db.included)
  const [start, setStart] = useState(db.start)
  const [message, setMessage] = useState('')

  function submit(event) {
    event.preventDefault()
    const payAmount = pay ? parseAmount(pay) : 0
    const budgetAmount = limit ? parseAmount(limit) : null
    const reserve = fixed ? parseAmount(fixed) : 0
    const openingAmount = cash ? parseAmount(cash.replace(/^-/, '')) : 0
    if (
      (salary && (payAmount === null || !/^\d+$/.test(payday) || +payday < 1 || +payday > 31)) ||
      (budget &&
        ((limit && budgetAmount === null) ||
          reserve === null ||
          (fixedDay && (!/^\d+$/.test(fixedDay) || +fixedDay < 1 || +fixedDay > 31)))) ||
      (opening && openingAmount === null)
    ) {
      setMessage('Check the amounts and days of the month. Amounts can have up to two decimal places.')
      return
    }
    if ((salary || budget) && !since) {
      setMessage('Choose an effective month.')
      return
    }
    if (opening && (!start || start > today || db.rows.some((row) => row.date < start))) {
      setMessage('Choose a tracking start on or before your first entry.')
      return
    }
    const next = { ...db }
    if (salary) next.rates = upsert(db.rates, { since, salary: payAmount, payday: +payday })
    if (budget)
      next.plans = upsert(db.plans, {
        since,
        budget: budgetAmount,
        fixed: reserve,
        fixedDay: fixedDay ? +fixedDay : null,
      })
    if (opening) {
      next.opening = cash.startsWith('-') ? -openingAmount : openingAmount
      if (
        included &&
        db.rows.some((r) => r.type === 'salary' && datePart(r.date) === (db.included || datePart(start)))
      )
        return setMessage('A salary is already recorded. Correct that entry first.')
      next.included = included ? db.included || datePart(start) : null
      next.start = start
    }
    if (save(next, setup ? 'Your starting plan was saved.' : 'Plan updated.')) close()
  }

  return (
    <form className="form" onSubmit={submit}>
      {setup && <p>Start with what you know. You can change these settings later in Plan.</p>}
      {(salary || budget) && (
        <Field label="Effective month" hint="Earlier months keep the plan that applied at the time.">
          <input type="month" value={since} onChange={(event) => setSince(event.target.value)} />
        </Field>
      )}
      {salary && (
        <div className="form-grid">
          <Field label="Monthly take-home">
            <AmountInput value={pay} change={setPay} />
          </Field>
          <Field label="Payday" hint="Uses the last day in shorter months.">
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
      {budget && (
        <div className="form-grid">
          <Field label="Expense limit" hint="Leave blank for no limit.">
            <AmountInput value={limit} change={setLimit} />
          </Field>
          <Field label="Fixed-bill allowance">
            <AmountInput value={fixed} change={setFixed} />
          </Field>
        </div>
      )}
      {budget && !setup && (
        <Field
          label="Fixed bills due by (optional)"
          hint="Day of the month when your reserved bills should be paid."
        >
          <input
            type="number"
            min="1"
            max="31"
            placeholder="No due day"
            value={fixedDay}
            onChange={(event) => setFixedDay(event.target.value)}
          />
        </Field>
      )}
      {opening && (
        <div className="form-grid">
          <Field label="Cash at start" hint="Use a minus sign for a shortfall.">
            <AmountInput value={cash} change={setCash} />
          </Field>
          <Field label="Tracking start">
            <input
              type="date"
              max={today}
              value={start}
              onChange={(event) => setStart(event.target.value)}
            />
          </Field>
        </div>
      )}
      {opening && (
        <label className="checkbox">
          <input type="checkbox" checked={included} onChange={(e) => check(e.target.checked)} />
          Salary for {db.included || datePart(start)} is in opening cash
        </label>
      )}
      <FormError>{message || error}</FormError>
      <button type="submit" className="btn primary">
        Save {setup ? 'starting plan' : 'changes'}
      </button>
    </form>
  )
}
