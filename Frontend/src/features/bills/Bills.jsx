import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { Empty, Segments } from '../../components/controls.jsx'
import { Icon } from '../../components/icons.jsx'
import { cadence, fullDate } from '../../domain/bills.js'
import { label, newest, shift, sum } from '../../domain/model.js'
import { AddBill, BillIcon, BillRow } from './BillStrip.jsx'

function Manage({ b }) {
  const { items, open } = useApp()
  const next = items.find((t) => t.b.id === b.id)
  const active = b.status === 'active'
  const refill = b.interval === null
  return (
    <div className="rule-row">
      <button className="bill-row" onClick={() => open('bill', { b, item: next })}>
        <BillIcon b={b} />
        <span>
          <strong>{b.name}</strong>
          <small>
            {cadence(b.interval)} ·{' '}
            {active
              ? refill
                ? 'No due date'
                : next
                  ? 'Next ' + fullDate(next.due)
                  : 'Complete'
              : b.status}
          </small>
        </span>
        <Icon name="right" />
      </button>
      {active && refill && (
        <button className="btn secondary" onClick={() => open('payment', { b, item: { b } })}>
          Record refill
        </button>
      )}
    </div>
  )
}

export function Bills() {
  const { assist, db, items, today, navigate, fmt, open } = useApp()
  const [tab, setTab] = useState('Upcoming')
  const [search, setSearch] = useState('')
  const match = (name) => name.toLowerCase().includes(search.trim().toLowerCase())
  const end = shift(today, 6)
  const list = items.filter((t) => match(t.b.name))
  const soon = list.filter((t) => t.due >= today && t.due <= end)
  const known = soon.filter((t) => !t.estimate)
  const estimates = soon.filter((t) => t.estimate && t.amount).length
  const pending = soon.filter((t) => !t.amount).length
  const first = soon[0]
  const history = db.rows.filter((r) => r.bill && match(r.bill.name)).sort(newest)
  const schedules = db.bills.filter((b) => match(b.name) && b.status !== 'ended')
  const groups = [
    ['Overdue', list.filter((t) => t.due < today)],
    ['Due soon', soon],
    ['Later', list.filter((t) => t.due > end)],
  ]
  return (
    <div className="bills-view">
      <button className="text-button" onClick={() => navigate('Plan')}>
        <Icon name="left" />
        Plan
      </button>
      <div className="between">
        <h1>Bills</h1>
        <AddBill primary />
      </div>
      <div className="bills-tools">
        <Segments
          values={['Upcoming', 'Paid', 'Schedules']}
          value={tab}
          select={setTab}
          label="Bill views"
        />
        <label className="bill-search">
          <Icon name="search" />
          <input
            type="search"
            aria-label="Search bills"
            placeholder="Find a bill"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
      </div>
      {assist?.bills}
      {tab === 'Upcoming' ? (
        <>
          <div className="graph-stack bills-stack">
            <div className="paper invoice-paper">
              <div className="between">
                <strong>{search ? 'Matching bills · ' : ''}Next 7 days</strong>
                <span className="count">
                  {soon.length} {soon.length === 1 ? 'bill' : 'bills'} due
                </span>
              </div>
              <strong
                className={
                  'big-total' + (known.length && fmt(sum(known)).length > 9 ? ' long-total' : '')
                }
              >
                {known.length ? fmt(sum(known)) : first ? 'Amount pending' : 'Nothing due'}
              </strong>
              <small>
                {label(today)} – {fullDate(end)}
                {estimates + pending > 0 ? ' · Estimates excluded' : ''}
              </small>
              {(estimates > 0 || pending > 0) && (
                <p>
                  {estimates} estimated · {pending} amount pending
                </p>
              )}
              {first && <BillRow item={first} />}
            </div>
            {first && (
              <div className="edge-frame">
                <button onClick={() => open('bill', { b: first.b, item: first })}>View details</button>
                <button
                  className="primary"
                  aria-label={'Record payment for ' + first.b.name}
                  onClick={() => open('payment', { item: first, b: first.b })}
                >
                  Record payment
                </button>
              </div>
            )}
          </div>
          {!list.length && (
            <Empty>
              {search ? 'No matching bills.' : 'Nothing due. Add a bill or open Schedules for refills.'}
            </Empty>
          )}
          {groups
            .map(([name, rows]) => [name, name === 'Due soon' ? rows.slice(1) : rows])
            .map(
              ([heading, rows]) =>
                rows.length > 0 && (
                  <section key={heading} className="panel schedule-list">
                    <h2>{heading === 'Due soon' ? 'Also due soon' : heading}</h2>
                    {rows.map((item, index) => (
                      <div key={item.key} className="rule-row">
                        <BillRow item={item} />
                        {(heading !== 'Later' || (!soon.length && index === 0)) && (
                          <button
                            className="btn secondary"
                            onClick={() => open('payment', { item, b: item.b })}
                          >
                            Record payment
                          </button>
                        )}
                      </div>
                    ))}
                  </section>
                )
            )}
          <p className="caption">
            Only recorded payments count as expenses. The next three unpaid cycles are shown.
          </p>
        </>
      ) : tab === 'Paid' ? (
        <section className="panel schedule-list">
          <h2>Payment history</h2>
          {history.length ? (
            history.map((r) => <BillRow key={r.id} paid={r} />)
          ) : (
            <Empty>No linked payments yet.</Empty>
          )}
        </section>
      ) : (
        <section className="panel schedule-list">
          <h2>Manage schedules</h2>
          {schedules.length ? (
            schedules.map((b) => <Manage key={b.id} b={b} />)
          ) : (
            <Empty>No matching schedules.</Empty>
          )}
        </section>
      )}
    </div>
  )
}
