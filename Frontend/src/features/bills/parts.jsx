import { useApp } from '../../app/context.js'
import { Stepper } from '../../components/controls.jsx'
import { CloseButton } from '../../components/Dialog.jsx'
import { Field } from '../../components/fields.jsx'
import { Icon } from '../../components/icons.jsx'
import { billIcon } from '../../domain/billCards.js'
import { cadence, templates } from '../../domain/bills.js'
import { label, levels, shift } from '../../domain/model.js'

// Sheet header for everything about one bill.
export function BillHead({ b, text, title, back }) {
  return (
    <header className="sheet-head bill-head">
      <span className="tile bill">
        <Icon name={billIcon(b)} size={25} />
      </span>
      <span className="row-text">
        <strong className="heading">{title || b.name}</strong>
        <small className="sub">{text}</small>
      </span>
      <CloseButton back={back} />
    </header>
  )
}

export function DayStepper({ label: name, day, change, min, max }) {
  return (
    <div className="field">
      <span className="field-name">{name}</span>
      <Stepper
        lessLabel="A day earlier"
        moreLabel="A day later"
        atStart={!!min && day <= min}
        atEnd={!!max && day >= max}
        less={() => change(shift(day, -1))}
        more={() => change(shift(day, 1))}
      >
        <label className="day-value">
          {day ? label(day, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : 'Choose a day'}
          <input
            type="date"
            aria-label={name}
            value={day}
            min={min}
            max={max || '9998-12-31'}
            onChange={(event) => event.target.value && change(event.target.value)}
          />
        </label>
      </Stepper>
    </div>
  )
}

export function BillChoices({ b, change }) {
  const { db } = useApp()
  return (
    <div className="form-grid">
      <Field label="Category">
        <select value={b.cat || ''} onChange={(event) => change({ cat: event.target.value })}>
          <option value="">{b.template === 7 ? b.name || 'Bill name' : templates[b.template]} (automatic)</option>
          {db.cats
            .filter((cat) => !cat.archived || b.cat === cat.id)
            .map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
        </select>
      </Field>
      <Field label="How necessary">
        <select value={b.level} onChange={(event) => change({ level: Number(event.target.value) })}>
          {levels.map((level, index) => (
            <option key={level} value={index}>
              {level}
            </option>
          ))}
        </select>
      </Field>
    </div>
  )
}

const leads = [0, 1, 2, 3, 5, 7, 14, 30]
const leadText = (n) => (n ? `${n} ${n === 1 ? 'day' : 'days'} before` : 'On the day')

export function RepeatField({ b, change }) {
  const custom = b.interval > 3
  const value = custom ? 'custom' : (b.interval ?? 'refill')
  return (
    <>
      <Field label="How often">
        <select
          value={value}
          onChange={(event) => {
            const next = event.target.value
            change({
              interval: next === 'custom' ? 4 : next === 'refill' ? null : Number(next),
              ...(next === 'refill' ? { variable: true } : {}),
            })
          }}
        >
          {[1, 2, 3].map((n) => (
            <option key={n} value={n}>
              {cadence(n)}
            </option>
          ))}
          <option value="custom">Another number of months</option>
          <option value="0">Once</option>
          <option value="refill">When I refill</option>
        </select>
      </Field>
      {custom && (
        <Field label="Months between bills">
          <input
            type="number"
            min="4"
            step="1"
            value={b.interval || ''}
            onChange={(event) => change({ interval: Math.max(4, Math.round(Number(event.target.value)) || 4) })}
          />
        </Field>
      )}
    </>
  )
}

export function MoreOptions({ b, change, children }) {
  const refill = b.interval === null
  return (
    <details className="options">
      <summary>
        More options
        <Icon name="plus" />
      </summary>
      <div className="form">
        {children}
        <BillChoices b={b} change={change} />
        {!refill && (
          <Field label="Remind me" hint="Shown while MoneyManager is open.">
            <select
              value={b.lead ?? 'off'}
              onChange={(event) => change({ lead: event.target.value === 'off' ? null : Number(event.target.value) })}
            >
              <option value="off">Don’t remind me</option>
              {leads.map((n) => (
                <option key={n} value={n}>
                  {leadText(n)}
                </option>
              ))}
            </select>
          </Field>
        )}
        {!!b.interval && (
          <Field label="Last day (optional)">
            <input type="date" value={b.end || ''} onChange={(event) => change({ end: event.target.value })} />
          </Field>
        )}
        <Field label="Notes">
          <input value={b.notes || ''} maxLength={200} onChange={(event) => change({ notes: event.target.value })} />
        </Field>
      </div>
    </details>
  )
}
