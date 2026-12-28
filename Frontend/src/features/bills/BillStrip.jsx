import { useApp } from '../../app/context.js'
import { IconButton } from '../../components/controls.jsx'
import { Icon } from '../../components/icons.jsx'
import { billIcons, fullDate, relative } from '../../domain/bills.js'
import { datePart, label, newest, shift } from '../../domain/model.js'

export function BillIcon({ b }) {
  return (
    <span className={'bill-icon tint-' + b?.template}>
      <Icon name={billIcons[b?.template] || 'calendar'} size={20} />
    </span>
  )
}

export function AddBill({ primary = false }) {
  const { open } = useApp()
  return (
    <button className={'btn ' + (primary ? 'primary' : 'secondary')} onClick={() => open('addBill')}>
      <Icon name="plus" />
      Add bill
    </button>
  )
}

export function BillRow({ item, quick = false, paid, featured = false }) {
  const { open, today, fmt, db } = useApp()
  const b = item?.b || db.bills.find((t) => t.id === paid.bill.series)
  const due = item?.due || paid?.bill.due
  const late = !paid && due < today
  return (
    <button
      className={'bill-row' + (featured ? ' featured-bill' : '')}
      onClick={() =>
        paid ? open('entry', { id: paid.id }) : open(quick ? 'payment' : 'bill', { item, b })
      }
    >
      <BillIcon b={b} />
      <span>
        <strong>{paid ? paid.bill.name : b.name}</strong>
        <small className={late ? 'late' : ''}>
          {paid ? (
            'Paid ' + fullDate(paid.date) + (due ? ' · Due ' + fullDate(due) : ' · Refill')
          ) : (
            <>
              {late && <Icon name="alert" size={14} />}Due{' '}
              {quick && due.slice(0, 4) === today.slice(0, 4) ? label(due) : fullDate(due)} ·{' '}
              {relative(due, today)}
            </>
          )}
        </small>
      </span>
      <strong
        className={
          'money' +
          (fmt(paid?.amount || item?.amount || 0).length > 9 || (!paid && !item.amount)
            ? ' wide-amount'
            : '')
        }
      >
        {paid ? fmt(paid.amount) : item.amount ? fmt(item.amount) : <small>Amount pending</small>}
        {item?.estimate && item.amount ? <small>Estimate</small> : null}
      </strong>
      {featured && <span className="btn primary">Record payment</span>}
      <Icon name="right" size={17} />
    </button>
  )
}

export function BillStrip() {
  const { db, items, today, month, navigate, open, page } = useApp()
  const old = month !== datePart(today)
  const due = old ? items.filter((t) => datePart(t.due) === month) : items.slice(0, 3)
  const paid = old
    ? db.rows.filter((r) => r.bill && datePart(r.bill.due || r.date) === month).sort(newest)
    : []
  const late = items.filter((t) => t.due < today).length
  return (
    <section className={'bill-strip' + (old ? ' historical' : '')}>
      <div className="bill-heading">
        {page === 'Home' && !old ? (
          <h2>
            <span className="desk-copy">Bills</span>
            <span className="phone-copy">Next bill</span>
          </h2>
        ) : (
          <h2>Bills</h2>
        )}
        <button className="text-button" onClick={() => navigate('Bills')}>
          {page === 'Home' ? (
            <>
              <span className="desk-copy">View all</span>
              <span className="phone-copy">All bills</span>
            </>
          ) : (
            'View all'
          )}
          {!old && late > 0 ? ' · ' + late + ' overdue' : ''}
        </button>
        <AddBill />
      </div>
      {!due.length &&
        !paid.length &&
        (!db.bills.length && !old ? (
          <button className="choice" onClick={() => open('addBill')}>
            <span>
              <strong>Add your first bill</strong>
              <small>Wi-Fi, rent or electricity</small>
            </span>
            <Icon name="right" />
          </button>
        ) : (
          <p>
            {old
              ? 'No bills due in this month.'
              : 'Nothing due. View all to check schedules and refills.'}
          </p>
        ))}
      {due.map((item, i) => (
        <BillRow key={item.key} item={item} featured={page === 'Home' && !i && !old} quick />
      ))}
      {paid.map((row) => (
        <BillRow key={row.id} paid={row} />
      ))}
    </section>
  )
}

export function ReminderLine() {
  const { db, items, today, open, save } = useApp()
  const alerts = items.filter(
    (t) => t.b.lead != null && t.due <= shift(today, t.b.lead) && !t.b.changes[t.original]?.dismissed
  )
  const item = alerts[0]
  if (!item) return null
  return (
    <aside className="reminder-line">
      <button className="text-button" onClick={() => open('payment', { item, b: item.b })}>
        <Icon name="bell" />
        {item.b.name} · {relative(item.due, today)}
        {alerts.length > 1 ? ' +' + (alerts.length - 1) : ''}
      </button>
      <IconButton
        icon="close"
        label="Dismiss bill reminder"
        onClick={() =>
          save(
            {
              ...db,
              bills: db.bills.map((b) =>
                b.id === item.b.id
                  ? {
                      ...b,
                      changes: {
                        ...b.changes,
                        [item.original]: { ...b.changes[item.original], dismissed: true },
                      },
                    }
                  : b
              ),
            },
            'Reminder dismissed.'
          )
        }
      />
    </aside>
  )
}
