import { useState } from 'react'
import { useApp } from '../../../app/context.js'
import { Field } from '../../../components/fields.jsx'
import { cadence } from '../../../domain/bills.js'
import { addBillsCommand } from '../../../domain/commands.js'
import { billsFrom, likeBill } from '../../../domain/describe.js'
import { parseAmount, toInput } from '../../../domain/model.js'
import { Amount } from '../figures.jsx'
import { ScheduleRows } from '../ScheduleRows.jsx'
import { Confirm } from './Confirm.jsx'
import { useConfirm } from './useConfirm.js'

const rhythms = [1, 2, 3, 6, 12, 0]

// Asks only for what the sentence did not say.
function Missing({ b, edit }) {
  const [value, setValue] = useState(toInput(b.amount))
  const { unsaid = [] } = b
  return (
    <>
      {unsaid.includes('amount') && (
        <Amount
          label={b.variable ? 'Expected amount, if you know it' : 'Amount'}
          value={value}
          change={(raw) => {
            setValue(raw)
            edit({ amount: parseAmount(raw) || null })
          }}
        />
      )}
      {unsaid.includes('interval') && b.interval !== null && (
        <Field label="How often" hint="The sentence did not say.">
          <select value={b.interval} onChange={(event) => edit({ interval: Number(event.target.value) })}>
            {rhythms.map((months) => (
              <option key={months} value={months}>
                {cadence(months)}
              </option>
            ))}
          </select>
        </Field>
      )}
    </>
  )
}

export function BillsForm({ proposal }) {
  const { db } = useApp()
  const form = useConfirm(proposal)
  const [rows, setRows] = useState(proposal.draft.bills)
  function prepare() {
    const bills = billsFrom(rows, db)
    const message = bills.length === 1 ? `${bills[0].name} scheduled.` : `${bills.length} bills scheduled.`
    return [{ bills }, message, addBillsCommand(bills)]
  }
  return (
    <div className="form ai-form">
      <ScheduleRows
        rows={rows}
        known={(b) => likeBill(b, db)}
        set={(next) => {
          setRows(next)
          form.warn('')
        }}
      >
        {(b, edit) => <Missing b={b} edit={edit} />}
      </ScheduleRows>
      {!rows.length && <p>No bills left. Go back and edit the sentence.</p>}
      <Confirm form={form} save={prepare} label={rows.length > 1 ? `Schedule ${rows.length} bills` : 'Schedule bill'} />
    </div>
  )
}
