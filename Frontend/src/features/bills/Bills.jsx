import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { DayStamp, MonthHead, Payday } from '../../components/cards.jsx'
import { Empty, IconButton, Segments, Switch } from '../../components/controls.jsx'
import { Icon } from '../../components/icons.jsx'
import { lowerFirst } from '../../components/words.js'
import { nextPayday } from '../../domain/allowance.js'
import { billCards, billIcon } from '../../domain/billCards.js'
import { agenda, agendaEnd, byMonth, cadence, fullDate, monthName, relative, retire } from '../../domain/bills.js'
import { billCommand } from '../../domain/commands.js'
import { advance, datePart, effective, label, lastDay, newest, sum } from '../../domain/model.js'
import { BillStack, StackDots } from './BillStack.jsx'
import { NextWeeks } from './NextWeeks.jsx'
import { useBillStack } from './useBillStack.js'

const tabs = ['Upcoming', 'Paid', 'Schedules']
const countBills = (n) => (n === 1 ? 'One bill' : n + ' bills')

function summaryLines({ db, items, today, fmt }) {
  const payday = nextPayday(db, today)
  const until = payday || lastDay(datePart(today))
  const late = items.filter((item) => item.due < today)
  const before = items.filter((item) => item.due >= today && item.due <= until)
  const when = payday ? 'before payday' : 'this month'
  const month = advance(datePart(today), 1)
  const next = items.filter((item) => datePart(item.due) === month)
  const unknown = next.filter((item) => !item.amount)
  return {
    title: late.length
      ? countBills(late.length) + ' late'
      : before.length
        ? `${countBills(before.length)} left ${when}`
        : `Nothing left ${when}`,
    text: next.length
      ? `${label(month, { month: 'long' })} needs about ${fmt(sum(next.filter((item) => item.amount)))}${
          unknown.length ? `, plus ${unknown.map((item) => item.b.name).join(' and ')}` : ''
        }.`
      : 'Nothing is scheduled for next month.',
  }
}

function Upcoming({ match, bring }) {
  const { db, items, today, fmt, open } = useApp()
  const [all, showAll] = useState(false)
  const payday = nextPayday(db, today)
  const salary = payday && effective(db.rates, datePart(payday)).salary
  const list = items.filter((item) => match(item.b.name))
  const near = all ? list : list.filter((item) => item.due <= agendaEnd(today))
  const row = (item) => (
    <button
      type="button"
      className="row"
      key={item.key}
      onClick={() => {
        bring(item.b.group)
        window.scrollTo({ top: 0, behavior: 'smooth' })
      }}
    >
      <DayStamp day={item.due} warn={item.due < today} />
      <span className="row-text">
        <strong>{item.b.name}</strong>
        <small>
          {item.due < today ? 'Late, ' + lowerFirst(cadence(item.b.interval)) : cadence(item.b.interval)}
          {!item.amount ? ', no price yet' : item.estimate ? ', estimate' : ''}
        </small>
      </span>
      <span className="row-amount">{item.amount ? fmt(item.amount) : ''}</span>
    </button>
  )
  const paused = db.bills.filter((b) => b.status === 'paused' && match(b.name))
  return (
    <>
      {agenda(near, payday).map(({ month, list: days, total, about }) => (
        <section className="month-part" key={month}>
          <MonthHead title={monthName(month, today)} amount={total ? (about ? 'about ' : '') + fmt(total) : ''} />
          {days.map(({ day, item }) =>
            item ? (
              row(item)
            ) : (
              <Payday key="payday" day={day} amount={salary ? fmt(salary, true) : ''}>
                <strong>Payday</strong>
                <small>{relative(day, today)}</small>
              </Payday>
            )
          )}
        </section>
      ))}
      {!list.length && <Empty icon="calendar">Nothing is due.</Empty>}
      {list.length > near.length && (
        <button type="button" className="text-button" onClick={() => showAll(true)}>
          Show later dates
        </button>
      )}
      {paused.length > 0 && <h3 className="heading small">Paused</h3>}
      {paused.map((b) => (
        <div className="row" key={b.id}>
          <span className="tile">
            <Icon name={billIcon(b)} />
          </span>
          <span className="row-text">
            <strong>{b.name}</strong>
            <small>{cadence(b.interval)}</small>
          </span>
          <button type="button" className="btn soft small" onClick={() => open('resume', { b })}>
            <Icon name="play" size={16} weight={2.4} />
            Resume
          </button>
        </div>
      ))}
    </>
  )
}

const page = 40

function Paid({ match }) {
  const { db, today, fmt, open } = useApp()
  const [shown, show] = useState(page)
  const rows = db.rows.filter((row) => row.bill && match(row.bill.name)).sort(newest)
  if (!rows.length) return <Empty icon="check">Paid bills will show here.</Empty>
  // Whole months, because each one has its total.
  const last = datePart(rows[Math.min(shown, rows.length) - 1].date)
  const end = rows.filter((row) => datePart(row.date) >= last).length
  const parts = byMonth(rows.slice(0, end), (row) => row.date).map(({ month, list }) => (
    <section className="month-part" key={month}>
      <MonthHead title={monthName(month, today)} amount={fmt(sum(list))} />
      {list.map((row) => (
        <button type="button" className="row" key={row.id} onClick={() => open('entry', { id: row.id })}>
          <DayStamp day={row.date} />
          <span className="row-text">
            <strong>{row.bill.name}</strong>
            <small>{row.bill.due ? 'Was due ' + fullDate(row.bill.due) : 'Refill'}</small>
          </span>
          <span className="row-amount">{fmt(row.amount)}</span>
        </button>
      ))}
    </section>
  ))
  return (
    <>
      {parts}
      {rows.length > end && (
        <button type="button" className="text-button" onClick={() => show(end + page * 2)}>
          Show earlier bills
        </button>
      )}
    </>
  )
}

function Schedules({ match }) {
  const { db, items, today, open, save } = useApp()
  const list = db.bills.filter((b) => b.status !== 'ended' && match(b.name))
  if (!list.length) return <Empty icon="calendar">No bills yet.</Empty>
  return list.map((b) => {
    const active = b.status === 'active'
    const next = items.find((item) => item.b.id === b.id)
    return (
      <div className="row" key={b.id}>
        <button type="button" className="row-main" onClick={() => open('bill', { b, item: next })}>
          <span className="tile">
            <Icon name={billIcon(b)} />
          </span>
          <span className="row-text">
            <strong>{b.name}</strong>
            <small>
              {cadence(b.interval)}
              {!active ? ', paused' : next ? ', next ' + label(next.due) : b.interval === null ? '' : ', finished'}
            </small>
          </span>
        </button>
        <Switch
          on={active}
          label={b.name + ' schedule'}
          change={() =>
            active
              ? save(retire(db, b, today, 'paused'), b.name + ' paused.', billCommand(b, 'pause'))
              : open('resume', { b })
          }
        />
      </div>
    )
  })
}

export function Bills() {
  const { assist, db, items, today, navigate, fmt, open } = useApp()
  const [tab, setTab] = useState(tabs[0])
  const [search, setSearch] = useState('')
  const cards = billCards(db, items)
  const stack = useBillStack(cards)
  const { title, text } = summaryLines({ db, items, today, fmt })
  const match = (name) => name.toLowerCase().includes(search.trim().toLowerCase())
  const many = db.bills.length > 5 || db.rows.filter((row) => row.bill).length > 5
  const Tab = { Upcoming, Paid, Schedules }[tab]
  return (
    <>
      <section className="hero bills-hero">
        <header className="page-head">
          <span>
            <IconButton className="back" icon="left" label="Back to Plan" onClick={() => navigate('Plan')} />
            <h1 className="title">Bills</h1>
          </span>
          <IconButton className="hero-button" icon="plus" label="Add a bill" onClick={() => open('addBill')} />
        </header>
        <BillStack stack={stack} />
      </section>
      <section className="bills-sheet" data-ground="paper">
        <StackDots cards={cards} stack={stack} />
        <h2 className="headline">{title}</h2>
        <p className="lede">{text}</p>
        <Segments label="Which bills" values={tabs} value={tab} select={setTab} />
        {many && (
          <div className="search-field">
            <Icon name="search" />
            <input
              type="search"
              aria-label="Find a bill"
              placeholder="Find a bill"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
        )}
        {assist.bills}
        <div className="bill-list" key={tab}>
          <Tab match={match} bring={stack.bring} />
        </div>
        <p className="note">
          <Icon name="info" size={18} />
          This only records payments. It never moves money.
        </p>
      </section>
      <NextWeeks />
    </>
  )
}
