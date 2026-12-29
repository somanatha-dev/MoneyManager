import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { Dialog } from '../../components/Dialog.jsx'
import { AmountInput, Field, FormError } from '../../components/fields.jsx'
import { Icon } from '../../components/icons.jsx'
import { templateFor } from '../../domain/billCards.js'
import { billIcons, rule, slot, templates, validDate } from '../../domain/bills.js'
import { addBillCommand } from '../../domain/commands.js'
import { advance, datePart, dayOf, label, parseAmount, shift, toInput } from '../../domain/model.js'
import { BillDue } from './BillDue.jsx'
import { BillHead, DayStepper, MoreOptions, RepeatField } from './parts.jsx'

// The next bill after a payment that is already in the ledger.
function fromEntry(row, db) {
  const day = Number(row.date.slice(-2))
  const name = row.note || db.cats.find((cat) => cat.id === row.cat)?.name || ''
  return {
    ...rule(),
    name,
    amount: row.amount,
    level: row.level,
    cat: row.cat,
    start: dayOf(advance(datePart(row.date), 1), day),
    anchor: day,
  }
}

export function AddBill({ modal, back }) {
  const { assist, db, today, save, close, error, items } = useApp()
  const { row, draft, onReview } = modal
  const [b, setBill] = useState(() => draft || (row ? fromEntry(row, db) : { ...rule(), start: shift(today, 1) }))
  const [value, setValue] = useState(toInput(b.amount))
  const [message, setMessage] = useState('')
  const refill = b.interval === null
  const change = (patch) => {
    setBill({ ...b, ...patch })
    setMessage('')
  }
  // The template follows the name, and brings its usual rhythm with it.
  function rename(name) {
    const template = templateFor(name)
    if (template === b.template || row || draft) return change({ name, template })
    const { interval, variable } = rule(template)
    change({ name, template, interval, variable })
  }
  const dates = refill ? [] : [0, 1, 2].map((i) => slot(b, i)).filter(Boolean)

  function submit(event) {
    event.preventDefault()
    const amount = parseAmount(value)
    if (!b.name.trim()) return setMessage('Give the bill a name.')
    if (!refill && (!dates.length || !validDate(b.start))) return setMessage('Check the first day and the last day.')
    if (value ? !amount : !b.variable) return setMessage('Enter the amount, or say that it changes each time.')
    const clean = {
      ...b,
      amount,
      name: b.name.trim(),
      start: refill ? '' : b.start,
      end: b.interval ? b.end || '' : '',
      lead: refill ? null : b.lead,
    }
    if (onReview) return onReview(clean)
    if (save({ ...db, bills: [...db.bills, clean] }, clean.name + ' added.', addBillCommand(clean))) close(99)
  }

  return (
    <Dialog
      title="Add a bill"
      header={
        <BillHead {...{ b, back }} title={draft ? 'Check this bill' : 'Add a bill'} text="The icon follows the name" />
      }
    >
      {modal.fromEntry && items.length > 0 && (
        <section className="pay-now">
          <h3 className="heading small">Paying one of these?</h3>
          {items.slice(0, 3).map((item) => (
            <BillDue key={item.key} item={item} />
          ))}
        </section>
      )}
      <form className="form" onSubmit={submit}>
        {!draft && !row && assist.describeBills}
        <Field label="Name">
          <input
            data-focus=""
            value={b.name}
            maxLength={80}
            placeholder="Rent, Wi-Fi, gym"
            autoComplete="off"
            onChange={(event) => rename(event.target.value)}
          />
        </Field>
        {!b.name && (
          <div className="chips" role="group" aria-label="Common bills">
            {templates.slice(0, 7).map((name, index) => (
              <button type="button" className="chip" key={name} onClick={() => rename(name)}>
                <Icon name={billIcons[index]} size={18} />
                {name}
              </button>
            ))}
          </div>
        )}
        <Field label={b.variable ? 'Expected amount (optional)' : 'Amount'}>
          <AmountInput label="Bill amount" value={value} change={setValue} />
        </Field>
        {!refill && (
          <label className="checkbox">
            <input
              type="checkbox"
              checked={b.variable}
              onChange={(event) => change({ variable: event.target.checked })}
            />
            The amount changes each time
          </label>
        )}
        <RepeatField b={b} change={change} />
        {!refill && (
          <DayStepper label="First due" day={b.start || today} change={(start) => change({ start, anchor: null })} />
        )}
        {dates.length > 1 && (
          <p>
            Then{' '}
            {dates
              .slice(1)
              .map((day) => label(day))
              .join(', ')}{' '}
            and so on.
          </p>
        )}
        <MoreOptions b={b} change={change} />
        <div className="commit">
          <FormError>{message || error}</FormError>
          <button className="btn primary large">{onReview ? 'Use these details' : 'Add bill'}</button>
        </div>
      </form>
    </Dialog>
  )
}
