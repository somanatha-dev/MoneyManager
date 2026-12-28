import { entryCommand } from '../../domain/commands.js'
import { useApp } from '../../app/context.js'
import { CardHead } from '../../components/cards.jsx'
import { SplitBar } from '../../components/charts/parts.jsx'
import { Empty, IconButton } from '../../components/controls.jsx'
import { Icon } from '../../components/icons.jsx'
import { AskButton, MonthButton, PageHead } from '../../components/PageHead.jsx'
import { billCards } from '../../domain/billCards.js'
import { openLoans } from '../../domain/insights.js'
import { changeEntry, datePart, earlier, label, lastDay, newest, ofType, uid } from '../../domain/model.js'
import { BillDue } from '../bills/BillDue.jsx'
import { LimitCard } from './LimitCard.jsx'

function Block({ tone, name, value, text, size, onClick }) {
  return (
    <button type="button" className={'block ' + tone} style={{ '--size': size }} onClick={onClick}>
      <span>{name}</span>
      <span>
        <strong>{value}</strong>
        {text && <small>{text}</small>}
      </span>
    </button>
  )
}

// The salary as four blocks. Their sizes follow the amounts.
function Blocks() {
  const { data, rate, month, today, fmt, open, prefs } = useApp()
  const salary = rate.salary || 0
  const head = (title, text) => (
    <div className="between plan-title">
      <div>
        <h2 className="headline">{title}</h2>
        <p className="lede">{text}</p>
      </div>
      {month !== datePart(today) && <MonthButton />}
    </div>
  )
  if (!salary || data.budget == null)
    return (
      <section>
        {head('Make a plan for the month', 'Two numbers are enough to start.')}
        <div className="blocks">
          <div>
            <Block
              tone="everyday"
              name="Salary"
              value={salary ? fmt(salary) : 'Set it'}
              size={1}
              onClick={() => open('salary')}
            />
          </div>
          <div>
            <Block
              tone="bills"
              name="Spending limit"
              value={data.budget == null ? 'Set it' : fmt(data.budget)}
              size={1}
              onClick={() => open('budget')}
            />
          </div>
        </div>
      </section>
    )
  const reserve = Math.min(data.reserved, data.budget)
  const everyday = data.budget - reserve
  const rest = salary - data.budget - data.invest
  const size = (value) => (prefs.hidden ? 1 : (Math.max(0, value) / salary) * 100)
  return (
    <section>
      {head(`Where ${fmt(salary)} goes`, 'Tap a block to change it.')}
      <div className="blocks">
        <div style={{ '--size': size(data.budget) }}>
          <Block
            tone="everyday"
            name="Everyday"
            value={fmt(everyday)}
            text={fmt(data.everyday) + ' used'}
            size={size(everyday)}
            onClick={() => open('budget')}
          />
          {reserve > 0 && (
            <Block
              tone="bills"
              name="Rent and bills"
              value={fmt(reserve)}
              size={size(reserve)}
              onClick={() => open('budget')}
            />
          )}
        </div>
        <div style={{ '--size': size(salary - data.budget) }}>
          {data.invest > 0 && (
            <Block
              tone="invested"
              name="Invested"
              value={fmt(data.invest)}
              size={size(data.invest)}
              onClick={() => open('list', { title: 'Invested', type: 'invest', addType: 'invest' })}
            />
          )}
          <Block
            tone="open"
            name={rest < 0 ? 'More than your salary' : 'Not planned yet'}
            value={fmt(Math.abs(rest))}
            size={size(rest)}
            onClick={() => (data.invest ? open('budget') : open('entry', { type: 'invest' }))}
          />
        </div>
      </div>
    </section>
  )
}

function BillsCard() {
  const { db, items, navigate, open } = useApp()
  const count = billCards(db, items).length
  return (
    <section className="card">
      <CardHead title="Bills">
        <button type="button" className="text-button" onClick={() => (count ? navigate('Bills') : open('addBill'))}>
          {count ? `See all ${count}` : 'Add a bill'}
        </button>
      </CardHead>
      {items.slice(0, 2).map((item) => (
        <BillDue key={item.key} item={item} />
      ))}
      {!items.length && <Empty icon="calendar">{count ? 'Nothing is due.' : 'Rent, Wi-Fi or electricity.'}</Empty>}
    </section>
  )
}

function BorrowingCard() {
  const { db, today, fmt, open, prefs } = useApp()
  const loans = openLoans(db)
  const settled = ofType(db.rows, 'borrow').filter((loan) => !loans.some((item) => item.id === loan.id))
  return (
    <section className="card">
      <CardHead title="Borrowing">
        <button type="button" className="text-button" onClick={() => open('entry', { type: 'borrow' })}>
          <Icon name="plus" size={18} />
          Loan
        </button>
      </CardHead>
      {loans.map((loan) => (
        <div className="loan" key={loan.id}>
          <button type="button" onClick={() => open('loan', { id: loan.id })}>
            <strong className="figure">{fmt(loan.rest)}</strong>
            <span className="sub">
              left to pay {loan.note}
              {loan.due
                ? ` by ${label(loan.due, { weekday: 'short', day: 'numeric', month: 'short' })}${loan.due < today ? ', late' : ''}`
                : ''}
            </span>
          </button>
          <SplitBar
            thin
            hidden={prefs.hidden}
            parts={[
              { key: 'paid', value: loan.amount - loan.rest, color: 'var(--good)' },
              { key: 'rest', value: loan.rest, color: 'var(--raised-2)' },
            ]}
          />
          <p className="between sub">
            <span>{fmt(loan.amount - loan.rest)} paid back</span>
            <span>{fmt(loan.amount)} borrowed</span>
          </p>
          <button
            type="button"
            className="btn soft full"
            onClick={() => open('entry', { type: 'repay', loan: loan.id })}
          >
            Record a repayment
          </button>
        </div>
      ))}
      {!loans.length && <Empty icon="user">You don’t owe anyone.</Empty>}
      {settled.length > 0 && (
        <button type="button" className="text-button" onClick={() => open('debt')}>
          {settled.length === 1 ? '1 loan paid back' : settled.length + ' loans paid back'}
        </button>
      )}
    </section>
  )
}

function MoneyRow({ icon, name, text, value, onClick, children }) {
  return (
    <div className="row">
      <button type="button" className="row-main" onClick={onClick}>
        <span className="tile">
          <Icon name={icon} />
        </span>
        <span className="row-text">
          <strong>{name}</strong>
          <small>{text}</small>
        </span>
      </button>
      {children || <span className="row-amount">{value}</span>}
    </div>
  )
}

function OtherMoney() {
  const { db, data, month, today, time, rate, payDate, salaryDue, prefs, fmt, open, save } = useApp()
  const cutoff = earlier(today, lastDay(month))
  const latest = (type) => ofType(data.rows, type).sort(newest)[0]
  const [salary, invested, income] = ['salary', 'invest', 'income'].map(latest)
  const describe = (row, empty) => (row ? `${row.note ? row.note + ', ' : ''}${label(row.date)}` : empty)

  function salaryArrived() {
    const manual = () => open('entry', { type: 'salary', date: cutoff })
    if (prefs.hidden) return manual()
    const row = {
      ...{ id: uid(), type: 'salary', amount: rate.salary },
      ...{ note: 'Monthly salary', date: cutoff, time },
    }
    try {
      save(changeEntry(db, row), `Salary added, ${fmt(row.amount)}`, entryCommand(row))
    } catch {
      manual()
    }
  }

  const salaryText = salary
    ? 'Arrived ' + label(salary.date)
    : db.included === month
      ? 'Counted in your starting cash'
      : rate.salary
        ? (salaryDue ? 'Due ' : 'Expected ') + label(payDate)
        : 'Not set'
  return (
    <section className="card">
      <CardHead title="Other money" />
      <MoneyRow
        icon="bank"
        name="Salary"
        text={salaryText}
        value={fmt(salary?.amount || rate.salary || 0)}
        onClick={() => (salary ? open('entry', { id: salary.id }) : open('salary'))}
      >
        {salaryDue && (
          <button type="button" className="btn soft small" onClick={salaryArrived}>
            It arrived
          </button>
        )}
      </MoneyRow>
      <MoneyRow
        icon="chart"
        name="Investments"
        text={describe(invested, 'Nothing this month')}
        value={fmt(data.invest)}
        onClick={() => open('list', { title: 'Invested', type: 'invest', addType: 'invest' })}
      />
      <MoneyRow
        icon="in"
        name="Other income"
        text={describe(income, 'Nothing this month')}
        value={fmt(data.income)}
        onClick={() => open('list', { title: 'Other income', type: 'income', addType: 'income' })}
      />
      <MoneyRow
        icon="wallet"
        name="Cash balance"
        text={`Opened ${label(month + '-01', { month: 'long' })} at ${fmt(data.opening)}`}
        value={fmt(data.cash)}
        onClick={() => open('cash')}
      />
    </section>
  )
}

export function Plan() {
  const { assist, open } = useApp()
  return (
    <>
      <PageHead title="Plan">
        <AskButton />
        <IconButton icon="search" label="Search" onClick={() => open('search')} />
      </PageHead>
      <div className="page-column">
        <Blocks />
        <LimitCard />
        {assist?.plan}
      </div>
      <div className="page-column">
        <BillsCard />
        <BorrowingCard />
        <OtherMoney />
      </div>
    </>
  )
}
