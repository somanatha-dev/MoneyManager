import { useApp } from '../../app/context.js'
import { Dialog } from '../../components/Dialog.jsx'
import { DayStamp } from '../../components/cards.jsx'
import { Empty } from '../../components/controls.jsx'
import { Icon } from '../../components/icons.jsx'
import { payments } from '../../domain/billCards.js'
import { amend, cadence, fullDate, retire } from '../../domain/bills.js'
import { billCommand, occurrenceCommand } from '../../domain/commands.js'
import { label, sum } from '../../domain/model.js'
import { BillHead } from './parts.jsx'

function timing(row) {
  if (!row.bill.due) return 'Refill'
  const late = Math.round((Date.parse(row.date) - Date.parse(row.bill.due)) / 86400000)
  if (late === 0) return 'Paid on time'
  return late < 0 ? 'Paid early' : `Paid ${late === 1 ? 'a day' : late + ' days'} late`
}

function lastChange(rows, fmt) {
  const at = rows.findIndex((row, i) => rows[i + 1] && rows[i + 1].amount !== row.amount)
  if (at < 0) return rows.length > 1 ? 'It has cost the same every time.' : ''
  const gap = rows[at].amount - rows[at + 1].amount
  return `It went ${gap > 0 ? 'up' : 'down'} by ${fmt(Math.abs(gap))} in ${label(rows[at].date, { month: 'long' })}.`
}

function Bars({ rows }) {
  const { fmt, prefs } = useApp()
  const list = rows.slice(0, 5).reverse()
  const top = Math.max(...list.map((row) => row.amount))
  const newest = list.at(-1).amount
  return (
    <div className="history-bars" aria-hidden="true">
      {list.map((row) => (
        <span key={row.id}>
          <b>{fmt(row.amount)}</b>
          <i
            data-now={row.amount === newest || undefined}
            style={{ height: prefs.hidden ? 40 : Math.max(6, (row.amount / top) * 64) }}
          />
        </span>
      ))}
    </div>
  )
}

export function BillDetails({ b, item, back }) {
  const { db, items, today, fmt, open, save, close } = useApp()
  const live = db.bills.find((other) => other.group === b.group && other.status !== 'ended')
  const paused = live?.status === 'paused'
  const rows = payments(db, b.group)
  const unpaid = items.filter((other) => other.b.group === b.group)
  const recent = rows.slice(0, 5)
  return (
    <Dialog
      title={b.name}
      header={
        <BillHead
          {...{ b, back }}
          text={
            recent.length
              ? `${fmt(sum(recent))} over the last ${recent.length === 1 ? 'bill' : recent.length + ' bills'}`
              : cadence(b.interval) + (live ? (paused ? ', paused' : '') : ', stopped')
          }
        />
      }
    >
      <div className="form">
        {recent.length > 1 && (
          <div>
            <Bars rows={rows} />
            <p className="sub">{lastChange(rows, fmt)}</p>
          </div>
        )}
        {b.notes && <p>{b.notes}</p>}
        {live && (
          <div className="chips">
            <button
              type="button"
              className="chip"
              onClick={() => open('editBill', { b: live, item: item?.b.id === live.id ? item : undefined })}
            >
              <Icon name="edit" size={18} />
              Edit
            </button>
            {paused ? (
              <button type="button" className="chip" onClick={() => open('resume', { b: live })}>
                <Icon name="play" size={18} />
                Resume
              </button>
            ) : (
              <button
                type="button"
                className="chip"
                onClick={() =>
                  save(retire(db, live, today, 'paused'), b.name + ' paused.', billCommand(live, 'pause')) && close()
                }
              >
                <Icon name="pause" size={18} />
                Pause
              </button>
            )}
            {live.interval === null && !paused && (
              <button type="button" className="chip" onClick={() => open('payment', { b: live, item: { b: live } })}>
                <Icon name="check" size={18} />
                Record a refill
              </button>
            )}
          </div>
        )}
        {unpaid.length > 0 && (
          <div>
            <h3 className="heading small">Still to pay</h3>
            {unpaid.map((other) => (
              <div className="row" key={other.key}>
                <DayStamp day={other.due} warn={other.due < today} />
                <button type="button" className="row-text" onClick={() => open('payment', { b: other.b, item: other })}>
                  <strong>{other.amount ? fmt(other.amount) : 'No price yet'}</strong>
                  <small>
                    {label(other.due, { month: 'long', year: 'numeric' })}
                    {other.estimate && other.amount ? ', estimate' : ''}
                  </small>
                </button>
                <button
                  type="button"
                  className="text-button"
                  aria-label={'Skip ' + fullDate(other.due)}
                  onClick={() =>
                    save(
                      amend(db, other, { skip: true }),
                      b.name + ' skipped once.',
                      occurrenceCommand(other, { skip: true })
                    )
                  }
                >
                  Skip
                </button>
              </div>
            ))}
          </div>
        )}
        <div>
          <h3 className="heading small">Paid</h3>
          {rows.map((row) => (
            <button type="button" className="row" key={row.id} onClick={() => open('entry', { id: row.id })}>
              <DayStamp day={row.date} />
              <span className="row-text">
                <strong>{timing(row)}</strong>
                <small>{fullDate(row.date)}</small>
              </span>
              <span className="row-amount">{fmt(row.amount)}</span>
            </button>
          ))}
          {!rows.length && <Empty icon="clock">No payments yet.</Empty>}
        </div>
      </div>
    </Dialog>
  )
}
