import { useState } from 'react'
import { useApp } from '../../../app/context.js'
import { Field } from '../../../components/fields.jsx'
import { addEntriesCommand } from '../../../domain/commands.js'
import { entriesFrom, linkable, matchBill, sameAs } from '../../../domain/describe.js'
import { openLoans } from '../../../domain/insights.js'
import { money, names, parseAmount, sum } from '../../../domain/model.js'
import { EntryRows } from '../EntryRows.jsx'
import { Metric } from '../figures.jsx'
import { toRemember } from '../../../domain/suggest.js'
import { Remember } from '../Remember.jsx'
import { Confirm } from './Confirm.jsx'
import { useConfirm } from './useConfirm.js'

const types = Object.entries(names)

function Loans({ value, change }) {
  const { db } = useApp()
  const loans = openLoans(db)
  if (!loans.length) return <small className="note">There is no open loan. Record the borrowed money first.</small>
  return (
    <Field label="Loan you paid back">
      <select value={value || ''} onChange={(event) => change(event.target.value)}>
        <option value="">Choose</option>
        {loans.map((loan) => (
          <option key={loan.id} value={loan.id}>
            {loan.note}, {money(loan.rest)} left
          </option>
        ))}
      </select>
    </Field>
  )
}

export function EntriesForm({ proposal }) {
  const { db, today, time } = useApp()
  const form = useConfirm(proposal)
  const [rows, setRows] = useState(() => proposal.draft.rows.map(({ id, ...row }) => ({ ...row, key: id || row.key })))
  const set = (next) => {
    setRows(next)
    form.warn('')
  }
  function look(row) {
    const item = matchBill(row, db, today)
    const found = linkable(row, db, item)
    return { item, found, twins: found.length || row.link ? [] : sameAs(row, db.rows) }
  }
  function prepare() {
    const entries = entriesFrom(rows, db, today, time)
    const total = money(sum(entries))
    const message = entries.length === 1 ? `Saved, ${total}.` : `${entries.length} entries saved, ${total}.`
    return [{ entries }, message, addEntriesCommand(entries)]
  }
  const amounts = rows.map((row) => ({ ...row, amount: row.existingId ? 0 : parseAmount(row.raw) || 0 }))
  const spent = sum(amounts.filter((row) => row.type === 'expense'))
  const received = sum(amounts.filter((row) => ['income', 'salary', 'borrow'].includes(row.type)))
  const moved = sum(amounts.filter((row) => ['invest', 'repay'].includes(row.type)))
  return (
    <div className="form ai-form">
      <EntryRows {...{ rows, set, look, today, types }} level="How necessary">
        {(row, edit) => {
          const { twins } = look(row)
          const pattern = row.type === 'expense' && !row.source && toRemember(db, row.note, row.cat)
          return (
            <>
              {row.type === 'repay' && <Loans value={row.loan} change={(loan) => edit({ loan })} />}
              {pattern && <Remember pattern={pattern} cat={row.cat} />}
              {twins.length > 0 && (
                <label className="checkbox">
                  <input
                    type="checkbox"
                    checked={!!row.createNew}
                    onChange={(event) => edit({ createNew: event.target.checked })}
                  />
                  {twins[0].note || 'The same entry'}, {money(twins[0].amount)}, is already saved for this day. I paid
                  twice.
                </label>
              )}
            </>
          )
        }}
      </EntryRows>
      {rows.length > 0 && (
        <div>
          {(spent > 0 || !received) && <Metric label="Expenses" value={spent} />}
          {received > 0 && <Metric label="Money in" value={received} />}
          {moved > 0 && <Metric label="Moved or paid back" value={moved} />}
        </div>
      )}
      <Confirm
        form={form}
        save={prepare}
        label={rows.length === 1 ? 'Save entry' : `Save ${rows.length || ''} entries`}
      />
    </div>
  )
}
