import { useApp } from '../../app/context.js'
import { Empty, Pair } from '../../components/controls.jsx'
import { Entries } from '../../components/entries.jsx'
import { Icon } from '../../components/icons.jsx'
import { label, newest, outstanding, sum } from '../../domain/model.js'

export function Loan({ id }) {
  const { db, today, fmt, open } = useApp()
  const loan = db.rows.find((row) => row.id === id)
  if (!loan) return <Empty>This borrowing was removed.</Empty>
  const rest = outstanding(db, loan)
  const payments = db.rows.filter((row) => row.loan === id).sort(newest)
  return (
    <div className="form">
      <div className="review-banner">
        <span className="section-icon">
          <Icon name="wallet" />
        </span>
        <span>
          <strong>{loan.note}</strong>
          <small>Borrowed {label(loan.date)}</small>
        </span>
        <b className="money">{rest ? fmt(rest) + ' left' : 'Paid back'}</b>
      </div>
      <div className="statement">
        <Pair name="Original principal" value={fmt(loan.amount)} onClick={() => open('entry', { id })} />
        <Pair name="Principal repaid" value={fmt(sum(payments))} />
        <Pair
          name="Due date"
          value={loan.due ? label(loan.due) + (rest && loan.due < today ? ' · Overdue' : '') : 'Not set'}
        />
      </div>
      <Entries rows={payments} dated empty="No repayments yet." />
      {rest > 0 && (
        <button
          type="button"
          className="btn primary"
          onClick={() => open('entry', { type: 'repay', loan: id })}
        >
          Record repayment
          <Icon name="arrow" size={17} />
        </button>
      )}
    </div>
  )
}
