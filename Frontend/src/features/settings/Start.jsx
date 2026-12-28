import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { AmountInput, Field, FormError } from '../../components/fields.jsx'
import { datePart, fresh, label, parseAmount } from '../../domain/model.js'

const isDay = (text) => Number.isInteger(+text) && +text >= 1 && +text <= 31

// The first screen of a personal workspace. Everything can be changed later in Plan.
export function Start() {
  const { real, start, error } = useApp()
  const [date, setDate] = useState(real)
  const [cash, setCash] = useState('')
  const [pay, setPay] = useState('')
  const [payday, setPayday] = useState('1')
  const [limit, setLimit] = useState('')
  const [included, setIncluded] = useState(false)
  const [message, setMessage] = useState('')

  function submit(event) {
    event.preventDefault()
    const opening = parseAmount(cash.replace(/^-/, '') || '0')
    const badSalary = pay && (!parseAmount(pay) || !isDay(payday))
    if (!date || date > real || opening == null || badSalary || (limit && parseAmount(limit) == null))
      return setMessage('Check the date, amounts and payday. Use up to two decimal places.')
    const since = datePart(date)
    const db = fresh(date)
    db.opening = cash.startsWith('-') ? -opening : opening
    if (included) db.included = since
    if (pay) db.rates.push({ since, salary: parseAmount(pay), payday: +payday })
    if (limit) db.plans.push({ since, budget: parseAmount(limit), fixed: 0 })
    start(db)
  }

  return (
    <form className="form" noValidate onSubmit={submit}>
      <Field label="Money you have now">
        <AmountInput focus label="Money you have now" value={cash} change={setCash} placeholder="0" />
      </Field>
      <div className="form-grid">
        <Field label="Monthly salary">
          <AmountInput label="Monthly salary" value={pay} change={setPay} placeholder="0" />
        </Field>
        <Field label="Payday">
          <input type="number" min="1" max="31" value={payday} onChange={(event) => setPayday(event.target.value)} />
        </Field>
      </div>
      <Field label="Most you want to spend in a month" hint="This is how we work out what you can spend each day.">
        <AmountInput label="Monthly spending limit" value={limit} change={setLimit} placeholder="0" />
      </Field>
      <Field label="Start tracking from">
        <input type="date" max={real} value={date} onChange={(event) => setDate(event.target.value)} />
      </Field>
      <label className="checkbox">
        <input type="checkbox" checked={included} onChange={(event) => setIncluded(event.target.checked)} />
        That money already has {date ? label(date, { month: 'long' }) : 'this month'}’s salary
      </label>
      <div className="commit">
        <FormError>{message || error}</FormError>
        <button className="btn primary large">Start</button>
        <button type="button" className="text-button centred" onClick={() => start(fresh(real))}>
          Fill this in later
        </button>
      </div>
    </form>
  )
}
