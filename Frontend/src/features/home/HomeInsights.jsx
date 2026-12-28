import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { Icon } from '../../components/icons.jsx'
import { earlier, label, lastDay, ofType, sum, unreviewedDates } from '../../domain/model.js'

export function HomeInsights() {
  const { db, data, month, today, open, salaryDue, fmt } = useApp()
  const cutoff = earlier(today, lastDay(month))
  const pending = unreviewedDates(db, month + '-01', cutoff).filter((day) => day !== today)
  const overdue = ofType(db.rows, 'borrow').find(
    (row) =>
      row.due &&
      row.due <= cutoff &&
      row.amount > sum(db.rows.filter((item) => item.loan === row.id && item.date <= cutoff))
  )
  const notices = [
    salaryDue && {
      title: 'Salary awaiting confirmation',
      description: 'Record it once the money arrives.',
      action: () => open('entry', { type: 'salary', date: cutoff }),
    },
    overdue && {
      title: 'Loan payment due',
      description: label(overdue.due) + ' · ' + overdue.note,
      action: () => open('loan', { id: overdue.id }),
    },
    data.cash < Math.max(0, data.left ?? 0) && {
      title: 'Cash is below your spending allowance',
      description: 'Check the cash balance before spending.',
      action: () => open('cash'),
    },
    data.fixedUnpaid > 0 && {
      title: cutoff > data.fixedDue ? 'Fixed bills may be overdue' : 'Fixed bills due today',
      description: fmt(data.fixedUnpaid) + ' of reserved bills unrecorded · ' + label(data.fixedDue),
      action: () => open('budgetDetail'),
    },
    data.fixedOver > 0 && {
      title: 'Fixed bills exceeded the allowance',
      description: fmt(data.fixedOver) + ' above the plan.',
      action: () => open('budgetDetail'),
    },
  ].filter(Boolean)
  const [expanded, toggle] = useState(false)
  if (notices.length)
    return (
      <div className="notices">
        {(expanded ? notices : notices.slice(0, 1)).map((notice) => (
          <button
            key={notice.title}
            type="button"
            className="insight warning-insight"
            onClick={notice.action}
          >
            <span className="section-icon">
              <Icon name="alert" />
            </span>
            <span>
              <strong>{notice.title}</strong>
              <small>{notice.description}</small>
            </span>
            <Icon name="right" />
          </button>
        ))}
        {expanded && pending.length > 0 && (
          <button className="text-button" onClick={() => open('review', { date: pending[0] })}>
            {pending.length} to review · {label(pending[0])}
          </button>
        )}
        {notices.length + Number(pending.length > 0) > 1 && (
          <button aria-expanded={expanded} className="text-button" onClick={() => toggle(!expanded)}>
            {expanded
              ? 'Show less'
              : 'Show ' + (notices.length - 1 + Number(pending.length > 0)) + ' more'}
          </button>
        )}
      </div>
    )
  if (!pending.length) return null
  return (
    <button type="button" className="insight" onClick={() => open('review', { date: pending[0] })}>
      <span className="section-icon">
        <Icon name="clock" />
      </span>
      <span>
        <strong>
          {pending.length} {pending.length === 1 ? 'day' : 'days'} to review
        </strong>
        <small>Check {label(pending[0])} for missing expenses</small>
      </span>
      <Icon name="right" size={16} />
    </button>
  )
}
