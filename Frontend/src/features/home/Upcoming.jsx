import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { CardHead, DayStamp, Payday } from '../../components/cards.jsx'
import { Empty, IconButton } from '../../components/controls.jsx'
import { Entries } from '../../components/entries.jsx'
import { Icon } from '../../components/icons.jsx'
import { nextPayday } from '../../domain/allowance.js'
import { amend, relative } from '../../domain/bills.js'
import { occurrenceCommand, reviewCommand } from '../../domain/commands.js'
import { notices, openLoans } from '../../domain/insights.js'
import { datePart, effective, lastDay, shift } from '../../domain/model.js'
import { BillDue } from '../bills/BillDue.jsx'

function Notices() {
  const app = useApp()
  const [all, showAll] = useState(false)
  const list = notices(app)
  if (!list.length) return null
  return (
    <div className="notices">
      {(all ? list : list.slice(0, 1)).map((notice) => (
        <button type="button" className="row" key={notice.title} onClick={() => app.open(...notice.open)}>
          <span className={'tile round ' + (notice.quiet ? 'accent' : 'warn')}>
            <Icon name={notice.quiet ? 'clock' : 'alert'} />
          </span>
          <span className="row-text">
            <strong>{notice.title}</strong>
            <small>{notice.text}</small>
          </span>
          <Icon name="right" />
        </button>
      ))}
      {list.length > 1 && (
        <button type="button" className="text-button" aria-expanded={all} onClick={() => showAll(!all)}>
          {all ? 'Show less' : `Show ${list.length - 1} more`}
        </button>
      )}
    </div>
  )
}

// A past day with no entries: one tap says nothing was spent.
function EmptyDay({ day }) {
  const { db, save, add } = useApp()
  return (
    <div className="row">
      <DayStamp day={day} warn />
      <span className="row-text">
        <strong>Spent anything?</strong>
        <small>This day is empty</small>
      </span>
      <span className="row-actions">
        <button
          type="button"
          className="btn small"
          onClick={() =>
            save({ ...db, reviewed: { ...db.reviewed, [day]: true } }, 'Nothing spent that day.', reviewCommand(day))
          }
        >
          Nothing
        </button>
        <IconButton
          className="filled"
          icon="plus"
          label="Add what I spent that day"
          onClick={() => add({ date: day })}
        />
      </span>
    </div>
  )
}

export function Upcoming({ current }) {
  const { db, data, items, month, today, fmt, open, save, navigate, prefs } = useApp()
  if (!current) {
    const paid = data.rows.filter((row) => row.bill)
    return (
      <section className="card home-due">
        <CardHead title="Bills that month">
          <button type="button" className="text-button" onClick={() => navigate('Bills')}>
            All bills
          </button>
        </CardHead>
        <Entries rows={paid} dated empty="No bills were recorded." />
      </section>
    )
  }
  const payday = nextPayday(db, today)
  const until = payday || lastDay(month)
  const salary = payday && effective(db.rates, datePart(payday)).salary
  const due = items.filter((item) => item.due <= until)
  // A reminder can start before payday for a bill that falls after it.
  const reminders = items.filter(
    (item) =>
      item.due > until &&
      item.b.lead != null &&
      item.due <= shift(today, item.b.lead) &&
      !item.b.changes[item.original]?.dismissed
  )
  const loans = openLoans(db).filter((loan) => loan.due && loan.due <= until)
  let emptyDay = null
  for (let day = shift(today, -1); datePart(day) === month && day >= db.start && !emptyDay; day = shift(day, -1))
    if (!db.reviewed[day] && !db.rows.some((row) => row.date === day)) emptyDay = day
  const showEmptyDay = prefs.showInsights && emptyDay
  return (
    <section className="card home-due">
      <CardHead title={payday ? 'Before payday' : 'Coming up'}>
        <button type="button" className="text-button" onClick={() => navigate('Bills')}>
          All bills
        </button>
      </CardHead>
      {prefs.showInsights && <Notices />}
      {showEmptyDay && <EmptyDay day={emptyDay} />}
      {due.slice(0, 4).map((item) => (
        <BillDue key={item.key} item={item} />
      ))}
      {reminders.map((item) => (
        <div className="row" key={item.key}>
          <DayStamp day={item.due} />
          <button type="button" className="row-text" onClick={() => open('payment', { item, b: item.b })}>
            <strong>{item.b.name}</strong>
            <small>{relative(item.due, today)}, after payday</small>
          </button>
          <IconButton
            icon="close"
            label="Dismiss bill reminder"
            onClick={() =>
              save(
                amend(db, item, { dismissed: true }),
                'Reminder dismissed.',
                occurrenceCommand(item, { dismissed: true })
              )
            }
          />
        </div>
      ))}
      {loans.map((loan) => (
        <button type="button" className="row" key={loan.id} onClick={() => open('loan', { id: loan.id })}>
          <DayStamp day={loan.due} warn={loan.due < today} />
          <span className="row-text">
            <strong>Pay back {loan.note}</strong>
            <small>{loan.rest < loan.amount ? 'Last part of ' + fmt(loan.amount) : 'The full amount'}</small>
          </span>
          <span className="row-amount">{fmt(loan.rest)}</span>
        </button>
      ))}
      {!due.length && !loans.length && !reminders.length && !showEmptyDay && !db.bills.length && (
        <Empty icon="calendar">
          <button type="button" className="text-button" onClick={() => open('addBill')}>
            Add your first bill
          </button>
        </Empty>
      )}
      {salary > 0 && (
        <Payday day={payday} amount={fmt(salary, true)}>
          <strong>Salary</strong>
        </Payday>
      )}
    </section>
  )
}
