import { useApp } from '../../app/context.js'
import { Entries } from '../../components/entries.jsx'
import { Icon } from '../../components/icons.jsx'
import { datePart, during, expenses, label, sum } from '../../domain/model.js'

export function DayPanel({ compact = false }) {
  const { db, data, date, today, open, fmt, navigate, selectDay } = useApp()
  const rows = during(data.rows, date, date)
  const spending = expenses(rows)
  const checked = db.reviewed[date]
  const current = date === today
  const status = checked ? (spending.length ? 'Reviewed' : 'No spend') : 'To review'
  const displayDate = label(date, { weekday: 'short', month: 'short', day: 'numeric' })
  const viewDay = () => open('review', { date })
  return (
      <aside className={'day-ledger' + (compact ? ' compact' : '')} aria-label="Daily activity">
        <button className="daily-link" onClick={viewDay}>
          <span className={'review-dot ' + (checked ? 'checked' : 'check-needed')}>
            <Icon name={checked ? 'check' : 'clock'} />
          </span>
          <span>
            <strong>{current ? 'Today' : displayDate}</strong>
            <small>
              {current && <span className="desk-copy">{displayDate} · </span>}
              {spending.length} {spending.length === 1 ? 'expense' : 'expenses'}
              <span className="phone-copy"> · {checked ? status : 'Review day'}</span>
            </small>
          </span>
          <span>
            <strong className="figure">{fmt(sum(spending))}</strong>
            <small className={'desk-copy ' + (checked ? 'checked' : 'check-needed')}>
              <Icon name={checked ? 'check' : 'clock'} size={15} />
              {checked ? status : 'Review day'}
            </small>
          </span>
          <Icon name="right" size={16} />
        </button>
        <div className="daily-list">
          <Entries
            rows={compact ? spending.slice(0, 5) : spending}
            empty={checked ? 'No spending confirmed.' : 'No recorded expenses.'}
          />
          {!compact && rows.length > spending.length && (
            <>
              <h3>Money movements</h3>
              <Entries rows={rows.filter((r) => r.type !== 'expense')} />
            </>
          )}
          <div className="day-actions">
            <button className="text-button" onClick={compact ? () => navigate('Activity') : viewDay}>
              {compact ? 'All activity' : checked ? 'View day' : 'Review day'}
              <Icon name="right" />
            </button>
            {!compact && (
              <button className="text-button" onClick={() => open('entry', { date })}>
                <Icon name="plus" />
                Add expense
              </button>
            )}
          </div>
        </div>
        {!current && datePart(date) === datePart(today) && (
          <button className="text-button" onClick={() => selectDay(today)}>
            Return to today
          </button>
        )}
      </aside>
    )
}
