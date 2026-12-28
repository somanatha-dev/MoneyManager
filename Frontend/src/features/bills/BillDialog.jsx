import { useApp } from '../../app/context.js'
import { Dialog } from '../../components/Dialog.jsx'
import { Entries } from '../../components/entries.jsx'
import { Icon } from '../../components/icons.jsx'
import { fullDate, paidHistory } from '../../domain/bills.js'
import { Editor, Identity, Invoice, Payment } from './BillForms.jsx'

function BillDetail({ b, item, back }) {
  const { db, items, open, fmt, prefs } = useApp()
  const history = paidHistory(db, b)
  const list = items.filter((t) => t.b.id === b.id)
  const active = b.status === 'active'
  const refill = b.interval === null
  const action = (title) => open('invoice', { b, item, title })
  return (
    <Dialog title="Bill details" back={back}>
      <div className="form">
        <Identity b={b} item={item} />
        {item && (
          <h2>
            {item.amount ? fmt(item.amount) + (item.estimate ? ' estimate' : ' due') : 'Amount pending'}
          </h2>
        )}
        {b.notes && <p>{b.notes}</p>}
        {(item || (active && refill)) && (
          <button className="btn primary" onClick={() => open('payment', { b, item: item || { b } })}>
            {refill ? 'Record refill' : 'Record payment'}
          </button>
        )}
        {item && (
          <div className="actions">
            {['Update invoice amount', 'Reschedule this one', 'Skip this occurrence'].map((t) => (
              <button key={t} className="choice" onClick={() => action(t)}>
                {t}
                <Icon name="right" />
              </button>
            ))}
          </div>
        )}
        {list.length > 0 && (
          <div>
            <h3>Unpaid dates</h3>
            {list.map((t) => (
              <button
                className="choice"
                key={t.key}
                disabled={item?.key === t.key}
                onClick={() => open('bill', { b, item: t })}
              >
                {fullDate(t.due)} ·{' '}
                {t.amount ? fmt(t.amount) + (t.estimate ? ' estimate' : '') : 'Pending'}
                <Icon name={item?.key === t.key ? 'check' : 'right'} />
              </button>
            ))}
          </div>
        )}
        {b.status !== 'ended' && (
          <div className="actions">
            <h3>Schedule · {b.status}</h3>
            {active && (
              <button className="choice" onClick={() => open('editBill', { b, item })}>
                Edit this and future bills
                <Icon name="right" />
              </button>
            )}
            {[active ? 'Pause' : 'Resume', 'End schedule'].map((t) => (
              <button className="choice" key={t} onClick={() => action(t)}>
                {t}
                <Icon name="right" />
              </button>
            ))}
          </div>
        )}
        <div>
          <h3>Payment history</h3>
          {history.length > 0 && (
            <p>
              Last paid {fmt(history[0].amount)} on {fullDate(history[0].date)}
            </p>
          )}
          <Entries rows={history} dated empty="No payments recorded." />
        </div>
        {prefs.hidden && <small>Amounts are hidden.</small>}
      </div>
    </Dialog>
  )
}

export function BillDialog({ modal, back }) {
  const { db, items } = useApp()
  const b = db.bills.find((t) => t.id === modal.b?.id)
  const item = modal.item?.key ? items.find((t) => t.key === modal.item.key) : modal.item
  if (modal.b && (!b || (modal.item && !item)))
    return (
      <Dialog title="Bill updated" back={back}>
        This date has changed. Close to see the latest bills.
      </Dialog>
    )
  const props = { b, item, back, title: modal.title }
  if (modal.kind === 'bill') return <BillDetail {...props} />
  if (modal.kind === 'payment') return <Payment {...props} />
  if (modal.kind === 'invoice') return <Invoice {...props} />
  return <Editor modal={modal} back={back} />
}
