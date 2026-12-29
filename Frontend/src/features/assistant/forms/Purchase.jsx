import { useState } from 'react'
import { useApp } from '../../../app/context.js'
import { Pair } from '../../../components/controls.jsx'
import { fullDate } from '../../../domain/bills.js'
import { forecast } from '../../../domain/forecast.js'
import { label, money, parseAmount } from '../../../domain/model.js'
import { Amount } from '../figures.jsx'

/** What a purchase would leave until payday. Nothing here is saved. */
export function Purchase() {
  const { db, today, fmt, ask, open } = useApp()
  const [price, setPrice] = useState('')
  const cost = parseAmount(price) || 0
  const plan = forecast(db, today, { cost })
  if (!plan)
    return (
      <div className="form ai-form">
        <p>Set your payday first. Then this can count what is due until your next salary.</p>
        <button type="button" className="btn primary" onClick={() => open('salary')}>
          Set salary and payday
        </button>
      </div>
    )
  const minus = (value) => (value ? '−' + fmt(value) : fmt(0))
  const short = plan.left < 0
  return (
    <div className="form ai-form">
      <Amount label="Purchase price" value={price} change={setPrice} focus />
      <div>
        <Pair name="Cash now" value={fmt(plan.cash)} onClick={() => open('cash')} />
        {cost > 0 && <Pair name="This purchase" value={minus(cost)} />}
        <Pair name="Bills until payday" value={minus(plan.fixed)} />
        {plan.estimates > 0 && <Pair name="Bills you estimated" value={minus(plan.estimates)} />}
        {plan.owed > 0 && <Pair name="Loans due until payday" value={minus(plan.owed)} />}
        {plan.kept > 0 && <Pair name="Already put aside for goals" value={minus(plan.kept)} />}
        {plan.planned > 0 && <Pair name="This month’s part for goals" value={minus(plan.planned)} />}
      </div>
      <div className="ai-highlight">
        <small>
          {short ? 'You would be short of' : 'About this much stays'} until {fullDate(plan.payday)}
        </small>
        <strong>{fmt(Math.abs(plan.left))}</strong>
      </div>
      <p className="sub">
        {plan.usual
          ? `Everyday spending is not taken off. At your usual pace it is about ${money(Math.round(plan.usual / 100) * 100)} by then. `
          : 'Everyday spending is not taken off. '}
        {plan.pending.length > 0 &&
          `${plan.pending.map((item) => item.b.name).join(' and ')} ${plan.pending.length === 1 ? 'has' : 'have'} no amount yet. `}
        {plan.gap?.name && `Your cash would run out on ${label(plan.gap.date)}, when ${plan.gap.name} is due.`}
      </p>
      {ask && cost > 0 && (
        <button type="button" className="text-button" onClick={() => ask(`Can I spend ${money(cost)} before payday?`)}>
          Ask about this
        </button>
      )}
    </div>
  )
}
