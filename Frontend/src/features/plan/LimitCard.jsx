import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { Standout, Strip } from '../../components/cards.jsx'
import { allowance, dayIsOver, untilText } from '../../domain/allowance.js'
import { planCommand } from '../../domain/commands.js'
import { datePart, days, effective, upsert } from '../../domain/model.js'

const reach = 20
const steps = [100, 500, 1000, 5000, 10000, 50000, 100000].map((rupees) => rupees * 100)
const stepFor = (budget) => steps.findLast((step) => step <= budget * 0.02) || steps[0]
const short = (value) => {
  const rupees = value / 100
  return rupees >= 100000 ? rupees / 100000 + 'L' : rupees >= 1000 ? rupees / 1000 + 'k' : String(rupees)
}

function Scale({ value, change, base, step, reserve }) {
  const { fmt } = useApp()
  const low = Math.max(step, base - reach * step)
  const high = low + reach * 2 * step
  const at = Math.max(0, Math.min(1, (value - low) / (high - low)))
  return (
    <div className="limit-scale" style={{ '--at': at }}>
      <div className="limit-ticks" aria-hidden="true">
        {Array.from({ length: reach * 2 + 1 }, (_, i) => (
          <i key={i} data-on={low + i * step <= value || undefined} data-long={i % 10 === 0 || undefined} />
        ))}
      </div>
      <div className="limit-labels" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i}>{short(low + i * 10 * step)}</span>
        ))}
      </div>
      <span className="limit-pin" aria-hidden="true" />
      <input
        type="range"
        aria-label="Spending limit"
        aria-valuetext={fmt(value)}
        min={low}
        max={high}
        step={step}
        value={value}
        onChange={(event) => change(Math.max(Number(event.target.value), reserve))}
      />
    </div>
  )
}

export function LimitCard() {
  const { db, data, month, today, time, fmt, open, save, prefs } = useApp()
  const [draft, setDraft] = useState(null)
  const plan = effective(db.plans, month)
  const budget = data.budget
  const edit = () => open('budget')

  if (budget == null || prefs.hidden)
    return (
      <Standout
        className="plan-limit"
        strip={
          <Strip label="Change your plan">
            <button type="button" onClick={edit}>
              {budget == null ? 'Set a limit' : 'Change limit'}
            </button>
            <button type="button" onClick={() => open('salary')}>
              Salary
            </button>
          </Strip>
        }
      >
        <span className="sub">Spending limit</span>
        <strong className="figure">{budget == null ? 'Not set' : fmt(budget)}</strong>
        <p className="sub">
          {budget == null ? 'Set one to see what you can spend each day.' : 'Show amounts to change it here.'}
        </p>
      </Standout>
    )

  const step = stepFor(budget)
  const value = draft ?? budget
  const next = {
    ...db,
    plans: upsert(db.plans, { ...plan, since: month, budget: value, fixed: plan.fixed || 0 }),
  }
  const share = month === datePart(today) ? allowance(next, today, dayIsOver(db, today, time)) : null
  const perDay = share ? share.byLimit : Math.max(0, Math.floor((value - (plan.fixed || 0)) / days(month) / 100) * 100)
  const reserve = plan.fixed || 0
  const move = (by) => setDraft(Math.max(step, reserve, Math.round((value + by) / step) * step))
  const changed = value !== budget
  return (
    <Standout
      className="plan-limit"
      strip={
        <Strip label="Change your plan">
          <button type="button" onClick={() => move(-step)}>
            −{fmt(step)}
          </button>
          <button type="button" onClick={() => move(step)}>
            +{fmt(step)}
          </button>
          <button type="button" onClick={() => open('salary')}>
            Salary
          </button>
          <button
            type="button"
            disabled={!changed}
            aria-pressed={changed || undefined}
            onClick={() =>
              save(next, `Your limit is now ${fmt(value)}.`, planCommand({ plan: next.plans.at(-1) })) && setDraft(null)
            }
          >
            Save
          </button>
        </Strip>
      }
    >
      <div className="between limit-figures">
        <button type="button" onClick={edit}>
          <span className="sub">Spending limit</span>
          <strong className="figure">{fmt(value)}</strong>
        </button>
        <span>
          <span className="sub">{share?.free < 0 ? 'You are over by' : 'That gives you'}</span>
          <strong aria-live="polite">{share?.free < 0 ? fmt(-share.free) : fmt(perDay) + ' a day'}</strong>
        </span>
      </div>
      <Scale {...{ value, step, reserve }} base={Math.round(budget / step) * step} change={setDraft} />
      {share?.isShort && share.free >= 0 && (
        <p className="sub">
          Your money only allows {fmt(share.daily)} {untilText(share)}.
        </p>
      )}
    </Standout>
  )
}
