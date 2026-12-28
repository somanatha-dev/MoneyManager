import { useApp } from '../../app/context.js'
import { DayStamp } from '../../components/cards.jsx'
import { relative } from '../../domain/bills.js'

const lower = (text) => text.charAt(0).toLowerCase() + text.slice(1)

// One unpaid bill with its date and a way to record the payment.
export function BillDue({ item }) {
  const { today, fmt, open } = useApp()
  return (
    <div className="row">
      <DayStamp day={item.due} warn={item.due < today} />
      <button type="button" className="row-text" onClick={() => open('bill', { b: item.b, item })}>
        <strong>{item.b.name}</strong>
        <small>
          {item.amount ? (item.estimate ? 'About ' : '') + fmt(item.amount) : 'Amount not known yet'},{' '}
          {lower(relative(item.due, today))}
        </small>
      </button>
      <span className="row-actions">
        <button
          type="button"
          className="btn soft small"
          aria-label={'Mark ' + item.b.name + ' as paid'}
          onClick={() => open('payment', { item, b: item.b })}
        >
          Mark paid
        </button>
      </span>
    </div>
  )
}
