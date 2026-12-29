import { useApp } from '../../app/context.js'
import { SplitBar } from '../../components/charts/parts.jsx'
import { Empty, Pair } from '../../components/controls.jsx'
import { Entries } from '../../components/entries.jsx'
import { label, newest, outstanding } from '../../domain/model.js'

export function Loan({ modal }) {
  const { db, today, fmt, open, prefs } = useApp()
  const loan = db.rows.find((row) => row.id === modal.id)
  if (!loan) return <Empty>This loan was removed.</Empty>
  const rest = outstanding(db, loan)
  const payments = db.rows.filter((row) => row.loan === loan.id).sort(newest)
  return (
    <div className="form">
      <div>
        <strong className="figure">{rest ? fmt(rest) : 'Paid back'}</strong>
        <p className="sub">
          {rest ? 'left of' : 'All of'} {fmt(loan.amount)}
        </p>
      </div>
      <SplitBar
        thin
        hidden={prefs.hidden}
        parts={[
          { key: 'paid', value: loan.amount - rest, color: 'var(--good)' },
          { key: 'rest', value: rest, color: 'var(--raised-2)' },
        ]}
      />
      <div>
        <Pair
          name={'Borrowed ' + label(loan.date)}
          value={fmt(loan.amount)}
          onClick={() => open('entry', { id: loan.id })}
        />
        <Pair
          name="Pay back by"
          value={loan.due ? label(loan.due) + (rest && loan.due < today ? ', late' : '') : 'No date'}
        />
      </div>
      <div>
        <h3 className="heading small">Repayments</h3>
        <Entries rows={payments} dated empty="None yet." />
      </div>
      {rest > 0 && (
        <button
          type="button"
          className="btn primary large"
          onClick={() => open('entry', { type: 'repay', loan: loan.id })}
        >
          Record a repayment
        </button>
      )}
    </div>
  )
}
