import { useApp } from '../../app/context.js'
import { Field } from '../../components/fields.jsx'
import { cadence, fullDate, slot } from '../../domain/bills.js'
import { money } from '../../domain/model.js'

export function ScheduleRows({ rows, set }) {
  const { open, db } = useApp()
  return (
    <>
      <p>Scheduling adds no expenses. Estimates and pending amounts stay separate.</p>
      {rows.map((b) => {
        const existing = db.bills.find(
          (x) => x.status !== 'ended' && x.name.toLowerCase() === b.name.toLowerCase()
        )
        const edit = (patch) => set(rows.map((r) => (r === b ? { ...r, ...patch } : r)))
        const dates = [0, 1, 2].map((i) => slot(b, i)).filter(Boolean)
        return (
          <section className="ai-box" key={b.id}>
            <div className="between">
              <h3 className="heading small">{b.name}</h3>
              <button type="button" className="text-button" onClick={() => set(rows.filter((x) => x !== b))}>
                Remove
              </button>
            </div>
            <strong>
              {b.amount ? money(b.amount) + (b.variable ? ' estimate' : ' fixed') : 'Amount pending'},{' '}
              {cadence(b.interval).toLowerCase()}
            </strong>
            {b.interval !== null && (
              <Field label="First due date">
                <input
                  type="date"
                  value={b.start || ''}
                  onChange={(e) => edit({ start: e.target.value, anchor: null })}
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
                  onChange={(e) => edit({ replace: e.target.checked ? existing.id : '' })}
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
