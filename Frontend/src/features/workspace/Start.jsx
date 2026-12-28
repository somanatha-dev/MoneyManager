import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { Dialog } from '../../components/Dialog.jsx'
import { AmountInput, Field, FormError } from '../../components/fields.jsx'
import { Icon } from '../../components/icons.jsx'
import { datePart, fresh, label, parseAmount } from '../../domain/model.js'

export function Start({ back }) {
  const { real, start, fmt, error } = useApp()
  const [date, set] = useState(real)
  const [cash, opening] = useState('')
  const [pay, salary] = useState('')
  const [day, payday] = useState('1')
  const [limit, budget] = useState('')
  const [included, check] = useState(false)
  const [message, warn] = useState('')
  const amount = parseAmount(cash.replace(/^-/, '') || '0')
  const value = cash.startsWith('-') ? -amount : amount
  function submit(e) {
    e.preventDefault()
    if (
      !date ||
      date > real ||
      amount == null ||
      (pay && (!parseAmount(pay) || !Number.isInteger(+day) || +day < 1 || +day > 31)) ||
      (limit && parseAmount(limit) == null)
    )
      return warn('Check the date, amounts and payday. Use up to two decimal places.')
    const db = fresh(date),
      since = datePart(date)
    db.opening = value
    if (included) db.included = since
    if (pay) db.rates.push({ since, salary: parseAmount(pay), payday: +day })
    if (limit) db.plans.push({ since, budget: parseAmount(limit), fixed: 0 })
    start(db)
  }
  return (
    <Dialog title="My numbers" back={back}>
      <form className="form start-form" onSubmit={submit}>
        <div className="paper start-paper">
          <Field label="Opening cash">
            <AmountInput focus label="Opening cash" value={cash} change={opening} placeholder="0" />
          </Field>
          <p>Enter what you already have on the day you start tracking.</p>
        </div>
        <Field label="Start date">
          <input type="date" max={real} value={date} onChange={(e) => set(e.target.value)} />
        </Field>
        <label className="checkbox">
          <input type="checkbox" checked={included} onChange={(e) => check(e.target.checked)} />
          This month’s salary is already in my cash
        </label>
        <h3>Add now or later</h3>
        <details className="options">
          <summary>
            Monthly salary <Icon name="plus" />
          </summary>
          <div className="form-grid">
            <Field label="Take-home">
              <AmountInput label="Take-home" value={pay} change={salary} />
            </Field>
            <Field label="Payday">
              <input
                type="number"
                min="1"
                max="31"
                value={day}
                onChange={(e) => payday(e.target.value)}
              />
            </Field>
          </div>
        </details>
        <details className="options">
          <summary>
            Spending limit <Icon name="plus" />
          </summary>
          <AmountInput label="Monthly spending limit" value={limit} change={budget} />
        </details>
        <p>
          {date && 'Start on ' + label(date) + ' with ' + fmt(value) + '. '}No salary will be added
          automatically.
        </p>
        <div className="commit">
          <FormError>{message || error}</FormError>
          <small>Saved in this browser on this device.</small>
          <button className="btn primary">Start tracking</button>
          <button type="button" className="text-button" onClick={() => start(fresh(real))}>
            Start with an empty ledger
          </button>
        </div>
      </form>
    </Dialog>
  )
}
