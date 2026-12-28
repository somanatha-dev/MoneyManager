import { useApp } from '../../app/context.js'
import { Entries } from '../../components/entries.jsx'
import { FormError } from '../../components/fields.jsx'
import { Icon } from '../../components/icons.jsx'
import { during, expenses, label, sum } from '../../domain/model.js'

export function Review({ modal }) {
  const { db, today, open, close, save, fmt, error, snooze } = useApp()
  const day = modal.date || today
  const rows = during(db.rows, day, day)
  const spending = expenses(rows)
  const movements = rows.filter((row) => row.type !== 'expense')
  const checked = db.reviewed[day]
  function confirm() {
    if (
      save(
        { ...db, reviewed: { ...db.reviewed, [day]: true } },
        spending.length ? 'Day marked reviewed.' : 'No spending confirmed.'
      )
    )
      close()
  }
  return (
    <div className="form">
      <div className="paper review-focus">
        <strong>
          {label(day, { weekday: 'long', day: 'numeric', month: 'long' })}
          {modal.preview ? ' · Preview' : ''}
        </strong>
        <strong className="big-total">{fmt(sum(spending))}</strong>
        <small>
          {spending.length} {spending.length === 1 ? 'expense' : 'expenses'} recorded ·{' '}
          {checked ? 'Reviewed' : 'To review'}
        </small>
      </div>
      <div className="between">
        <h2>Expenses</h2>
        <small>Tap to edit</small>
      </div>
      <Entries
        rows={spending}
        showCategory
        empty={checked ? 'No spending was reported.' : 'No expenses recorded. Did you spend anything?'}
      />
      {movements.length > 0 && (
        <div>
          <h3>Money movements</h3>
          <Entries rows={movements} />
        </div>
      )}
      <button type="button" className="btn secondary" onClick={() => open('entry', { date: day })}>
        <Icon name="plus" />
        Add missing expense
      </button>
      <small>{db.enabled ? 'Nightly review at ' + db.reminder + ' IST' : 'Nightly review off'}</small>
      <FormError>{error}</FormError>
      {!checked && (
        <button type="button" className="btn primary" onClick={confirm}>
          <Icon name="check" />
          {spending.length ? 'Mark day reviewed' : 'Confirm no spend'}
        </button>
      )}
      {!checked && !modal.preview && (
        <button type="button" className="text-button snooze" onClick={() => snooze(day)}>
          Snooze 15 min
        </button>
      )}
    </div>
  )
}
