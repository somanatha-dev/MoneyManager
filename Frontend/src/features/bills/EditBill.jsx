import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { Dialog } from '../../components/Dialog.jsx'
import { Segments } from '../../components/controls.jsx'
import { AmountInput, Field, FormError } from '../../components/fields.jsx'
import { Icon } from '../../components/icons.jsx'
import { amend, cadence, retire, slot, successor, validDate } from '../../domain/bills.js'
import { billCommand, occurrenceCommand, reviseBillCommand } from '../../domain/commands.js'
import { parseAmount, toInput } from '../../domain/model.js'
import { BillHead, DayStepper, MoreOptions, RepeatField } from './parts.jsx'

const scopes = ['Just this one', 'Every one from now']

export function EditBill({ b, item, back }) {
  const { db, today, save, close, error } = useApp()
  const refill = b.interval === null
  const [scope, setScope] = useState(item ? scopes[0] : scopes[1])
  const [draft, setDraft] = useState(b)
  const [value, setValue] = useState(toInput(item?.amount ?? b.amount))
  const [due, setDue] = useState(item?.due || b.start || today)
  const [stopping, setStopping] = useState(false)
  const [message, setMessage] = useState('')
  const change = (patch) => {
    setDraft({ ...draft, ...patch })
    setMessage('')
  }
  const all = scope === scopes[1]

  function submit(event) {
    event.preventDefault()
    const amount = parseAmount(value)
    if (value ? !amount : !b.variable && !refill) return setMessage('Enter a positive amount.')
    if (!refill && !validDate(due)) return setMessage('Choose a valid day.')
    let next, command
    if (!all) {
      const patch = { due, dismissed: false }
      if (amount && (item.estimate || amount !== item.amount)) patch.amount = amount
      command = occurrenceCommand(item, patch)
      next = amend(db, item, patch)
    } else {
      if (!draft.name.trim()) return setMessage('Give the bill a name.')
      const moved = item ? due !== item.due : due !== b.start
      const monthly = draft.interval !== null
      const clean = {
        ...draft,
        amount,
        name: draft.name.trim(),
        start: monthly ? (moved ? due : item?.original || draft.start || due) : '',
        // Keep the 31st as the 31st in later months unless the day was changed on purpose.
        anchor: moved || !monthly ? null : draft.anchor || Number((b.start || due).slice(-2)),
        end: draft.interval ? draft.end || '' : '',
        lead: monthly ? draft.lead : null,
      }
      if (monthly && !slot(clean, 0)) return setMessage('The last day comes before the first bill.')
      next = successor(db, b, today, clean, item?.original)
      command = reviseBillCommand(b, { ...clean, id: next.bills.at(-1).id }, item?.original)
    }
    if (save(next, draft.name.trim() + ' updated.', command)) close()
  }

  return (
    <Dialog
      title={'Edit ' + b.name}
      header={<BillHead {...{ b: draft, back }} text={cadence(b.interval)} title={'Edit ' + b.name} />}
    >
      <form className="form" onSubmit={submit}>
        <Field label={b.variable || refill ? 'Expected amount' : 'Amount'}>
          <AmountInput label="Amount" value={value} change={setValue} placeholder="Not known yet" />
        </Field>
        {!refill && <DayStepper label="Due" day={due} change={setDue} />}
        {item && <Segments label="Which bills to change" values={scopes} value={scope} select={setScope} />}
        {all && (
          <MoreOptions b={draft} change={change}>
            <Field label="Name">
              <input value={draft.name} maxLength={80} onChange={(event) => change({ name: event.target.value })} />
            </Field>
            <RepeatField b={draft} change={change} />
            {draft.interval !== null && (
              <label className="checkbox">
                <input
                  type="checkbox"
                  checked={!!draft.variable}
                  onChange={(event) => change({ variable: event.target.checked })}
                />
                The amount changes each time
              </label>
            )}
          </MoreOptions>
        )}
        <FormError>{message || error}</FormError>
        <button className="btn primary large">Save</button>
        {stopping ? (
          <>
            <p>No more dates are added. Anything already due and every payment stays.</p>
            <div className="buttons">
              <button type="button" className="btn" onClick={() => setStopping(false)}>
                Keep it
              </button>
              <button
                type="button"
                className="btn danger"
                onClick={() =>
                  save(retire(db, b, today, 'ended'), b.name + ' stopped.', billCommand(b, 'end')) &&
                  close(back ? 99 : 1)
                }
              >
                Stop it
              </button>
            </div>
          </>
        ) : (
          <button type="button" className="text-button centred danger-text" onClick={() => setStopping(true)}>
            Stop this bill for good
          </button>
        )}
      </form>
    </Dialog>
  )
}

export function ResumeBill({ b, back }) {
  const { db, today, save, close, error } = useApp()
  const refill = b.interval === null
  const [day, setDay] = useState(() => {
    // The first date from the old schedule that has not passed yet.
    for (let i = 0; i < 1200; i++) {
      const date = slot(b, i)
      if (!date) break
      if (date >= today) return date
    }
    return today
  })
  const [message, setMessage] = useState('')
  function submit(event) {
    event.preventDefault()
    if (!refill && (day < today || (b.end && day > b.end))) return setMessage('Choose a day inside the schedule.')
    const kept = !refill && b.start && Number(day.slice(-2)) === Number(slot({ ...b, start: b.start }, 0)?.slice(-2))
    const patch = { start: refill ? '' : day, anchor: kept ? b.anchor || Number(b.start.slice(-2)) : null }
    const next = successor(db, b, today, patch)
    const command = billCommand(b, 'resume', { id: next.bills.at(-1).id, ...patch })
    if (save(next, b.name + ' is back on.', command)) close(back ? 99 : 1)
  }
  return (
    <Dialog
      title={'Resume ' + b.name}
      header={<BillHead {...{ b, back }} title={'Resume ' + b.name} text={cadence(b.interval)} />}
    >
      <form className="form" onSubmit={submit}>
        {!refill && <DayStepper label="Next bill on" day={day} min={today} change={setDay} />}
        <p>Nothing is added for the time it was paused.</p>
        <FormError>{message || error}</FormError>
        <button className="btn primary large">
          <Icon name="play" />
          Resume
        </button>
      </form>
    </Dialog>
  )
}
