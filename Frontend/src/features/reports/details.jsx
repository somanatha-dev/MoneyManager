import { useApp } from '../../app/context.js'
import { Bar, Empty, Pair } from '../../components/controls.jsx'
import { Entries } from '../../components/entries.jsx'
import { Icon } from '../../components/icons.jsx'
import { plannedBy } from '../../domain/chartData.js'
import {
  during,
  earlier,
  expenses,
  findMatches,
  label,
  lastDay,
  levels,
  monthName,
  ratio,
  shift,
  sum,
} from '../../domain/model.js'

export function BudgetDetail() {
  const { data, month, fmt, prefs, open } = useApp()
  return (
    <div className="form">
      <div className="review-banner">
        <span className="section-icon">
          <Icon name="target" />
        </span>
        <span>
          <strong>{data.left < 0 ? 'Over budget' : 'Budget left'}</strong>
          <small>{monthName(month)}</small>
        </span>
        <b className="money">{data.left === null ? 'No limit' : fmt(Math.abs(data.left))}</b>
      </div>
      <div className="statement">
        <p>Budget left is your monthly limit minus recorded expenses.</p>
        <Pair name="Monthly expense limit" value={data.budget == null ? 'Unset' : fmt(data.budget)} />
        <Pair
          name="Expenses"
          value={fmt(data.expense)}
          onClick={() => open('list', { title: 'Expenses', type: 'expense' })}
        />
        <Pair
          name="Paid bills"
          value={fmt(data.fixed)}
          onClick={() => open('list', { title: 'Paid bills', type: 'expense', fixed: true })}
        />
        <Pair
          name="Everyday spending"
          value={fmt(data.everyday)}
          onClick={() => open('list', { title: 'Everyday spending', type: 'expense', fixed: false })}
        />
        <Pair name="Fixed bills reserved" value={fmt(data.reserved)} />
        <Pair
          name="Everyday allowance"
          value={data.dailyLimit == null ? 'Unset' : fmt(data.dailyLimit)}
        />
        {data.budget > 0 && (
          <Pair
            name="Budget used"
            value={prefs.hidden ? '•••' : ratio(data.expense, data.budget) + '%'}
          />
        )}
        {data.fixedUnpaid > 0 && <Pair name="Fixed bills still due" value={fmt(data.fixedUnpaid)} />}
        {data.fixedOver > 0 && <Pair name="Fixed bills above allowance" value={fmt(data.fixedOver)} />}
      </div>
      <button type="button" className="btn secondary" onClick={() => open('budget')}>
        Edit expense budget
        <Icon name="arrow" size={16} />
      </button>
    </div>
  )
}

export function CashDetail({ data }) {
  const { fmt, open } = useApp()
  const rows = [
    ['Opening cash', data.opening],
    ['Salary received', data.salary, 'salary'],
    ['Other income', data.income, 'income'],
    ['Borrowed', data.borrow, 'borrow'],
    ['Expenses', -data.expense, 'expense'],
    ['Invested', -data.invest, 'invest'],
    ['Repaid', -data.repay, 'repay'],
    ['Closing cash', data.cash],
    ['Debt outstanding', data.debt],
  ]
  return (
    <div className="statement">
      {rows.map(([name, value, type]) => (
        <Pair
          key={name}
          name={name}
          value={fmt(value, !!type)}
          className={name === 'Closing cash' ? 'statement-total' : ''}
          onClick={type && value ? () => open('list', { title: name, type }) : undefined}
        />
      ))}
    </div>
  )
}

export function Details({ modal }) {
  const { db, month, today, open, fmt, prefs, data: monthTotals } = useApp()
  const from = modal.from || month + '-01'
  const to = modal.to || earlier(today, lastDay(month))
  const rows = during(db.rows, from, to)
  if (modal.kind === 'dayList' || modal.kind === 'paceText') {
    let cumulative = 0
    const isPace = modal.kind === 'paceText'
    const days = []
    for (let day = from; day <= to; day = shift(day, 1)) {
      const spent = sum(expenses(during(rows, day, day)).filter((row) => !isPace || !row.fixed))
      cumulative += spent
      days.push({ day, spent, cumulative })
    }
    return days.length ? (
      <div className="statement">
        {days.map((item) => (
          <Pair
            key={item.day}
            name={
              label(item.day, { weekday: 'short', day: 'numeric', month: 'short' }) +
              (db.reviewed[item.day] ? '' : ' · To review')
            }
            value={
              isPace ? (
                <>
                  {fmt(item.spent)} spent
                  <br />
                  {fmt(item.cumulative)} so far
                  {monthTotals.dailyLimit != null && (
                    <>
                      <br />
                      {fmt(plannedBy(monthTotals.dailyLimit, item.day))} planned
                    </>
                  )}
                </>
              ) : (
                fmt(item.spent)
              )
            }
            onClick={() => open('review', { date: item.day })}
          />
        ))}
      </div>
    ) : (
      <Empty>No entries in this period.</Empty>
    )
  }
  if (modal.kind === 'priority') {
    const priority = expenses(rows).filter((row) => row.level === modal.level)
    const total = sum(priority)
    const ranked = db.cats
      .map((cat) => ({ ...cat, amount: sum(priority.filter((row) => row.cat === cat.id)) }))
      .filter((cat) => cat.amount)
      .sort((a, b) => b.amount - a.amount)
    return (
      <div className="form">
        <div className="review-total">
          <strong className="money">{fmt(total)}</strong>{' '}
          <span>{modal.title || levels[modal.level]} spending</span>
        </div>
        {ranked.length ? (
          ranked.map((cat) => (
            <button
              className="rank"
              type="button"
              key={cat.id}
              onClick={() => open('breakdown', { cat: cat.id, level: modal.level, from, to })}
            >
              <span className="between">
                {cat.name}
                <strong className="money">
                  {fmt(cat.amount)}
                  <Icon name="right" size={16} />
                </strong>
              </span>
              <Bar value={prefs.hidden ? 0 : ratio(cat.amount, total)} />
            </button>
          ))
        ) : (
          <Empty>No expenses in this priority.</Empty>
        )}
      </div>
    )
  }
  const matches = findMatches(
    modal.fixed != null ? rows.filter((r) => !!r.fixed === modal.fixed) : rows,
    db,
    { type: modal.type, cat: modal.cat, level: modal.level },
    prefs.hidden
  )
  const totals = sum(matches)
  const category = db.cats.find((cat) => cat.id === modal.cat)
  const priority = modal.level !== undefined && modal.level !== '' ? levels[modal.level] : ''
  const categoryTotal = sum(expenses(rows).filter((row) => row.cat === modal.cat))
  const priorityTotal = sum(expenses(rows).filter((row) => row.level === modal.level))
  return (
    <div className="form">
      <div className="between review-total">
        <strong className="money">{fmt(totals)}</strong>
        <span>
          {matches.length} {matches.length === 1 ? 'entry' : 'entries'}
        </span>
      </div>
      {category && priority && (
        <p className="report-denominator">
          {prefs.hidden
            ? 'Share of category and priority totals hidden.'
            : fmt(totals) +
              ' was ' +
              ratio(totals, priorityTotal) +
              '% of ' +
              priority +
              ' spending (' +
              fmt(priorityTotal) +
              ') and ' +
              ratio(totals, categoryTotal) +
              '% of ' +
              category.name +
              ' (' +
              fmt(categoryTotal) +
              ').'}
        </p>
      )}
      <Entries rows={matches} dated showCategory empty="No matching entries in this period." />
      {category && priority && (
        <button
          type="button"
          className="btn secondary"
          onClick={() => open('breakdown', { from, to, cat: category.id, level: '' })}
        >
          All {category.name.toLowerCase()} expenses
          <Icon name="arrow" size={16} />
        </button>
      )}
      {modal.addType && (
        <button
          type="button"
          className="btn primary"
          onClick={() => open('entry', { type: modal.addType })}
        >
          <Icon name="plus" />
          Add movement
        </button>
      )}
    </div>
  )
}
