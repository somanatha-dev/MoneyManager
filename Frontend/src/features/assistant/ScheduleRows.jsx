import { useApp } from '../../app/context.js'
import { Field } from '../../components/fields.jsx'
import { cadence, fullDate, slot } from '../../domain/bills.js'
import { money } from '../../domain/model.js'

/** Bills read from a sentence, to check before they are scheduled. `known(b)` finds one with the same name. */
export function ScheduleRows({ rows, set, known, children }) {
  const { open } = useApp()
  return (
    <>
      <p>Scheduling adds no expenses. Estimates and pending amounts stay separate.</p>
      {rows.map((b) => {
        const existing = known(b)
        const edit = (patch) => set(rows.map((row) => (row === b ? { ...row, ...patch } : row)))
        const dates = [0, 1, 2].map((i) => slot(b, i)).filter(Boolean)
        return (
          <section className="ai-box" key={b.id}>
            <div className="between">
              <h3 className="heading small">{b.name}</h3>
              <button type="button" className="text-button" onClick={() => set(rows.filter((row) => row !== b))}>
                Remove
              </button>
            </div>
            <strong>
              {b.amount ? money(b.amount) + (b.variable ? ' estimate' : ' fixed') : 'Amount pending'},{' '}
              {cadence(b.interval).toLowerCase()}
            </strong>
            {children?.(b, edit)}
            {b.interval !== null && (
              <Field label="First due date">
                <input
                  type="date"
                  value={b.start || ''}
                  onChange={(event) => edit({ start: event.target.value, anchor: null })}
                />
              </Field>
            )}
            <small className="note">
              {dates.length
                ? dates.map(fullDate).join(' → ')
                : b.interval === null
                  ? 'No due date'
                  : 'First date required'}
            </small>
            {existing && (
              <label className="checkbox">
                <input
                  type="checkbox"
                  checked={b.replace === existing.id}
                  onChange={(event) => edit({ replace: event.target.checked ? existing.id : '' })}
                />{' '}
                Already scheduled. Replace future dates for {existing.name}?
              </label>
            )}
            <button
              type="button"
              className="text-button"
              onClick={() =>
                open('addBill', {
                  draft: b,
                  onReview: (clean) => {
                    edit(clean)
                    history.back()
                  },
                })
              }
            >
              Edit schedule
            </button>
          </section>
        )
      })}
    </>
  )
}
