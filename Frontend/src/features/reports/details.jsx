import { useApp } from '../../app/context.js'
import { levelColors } from '../../components/charts/colors.js'
import { SplitBar } from '../../components/charts/parts.jsx'
import { DayStamp } from '../../components/cards.jsx'
import { Empty, Pair } from '../../components/controls.jsx'
import { CategoryTile, Entries } from '../../components/entries.jsx'
import { Icon } from '../../components/icons.jsx'
import { entryCount } from '../../components/words.js'
import { allowance, dayIsOver } from '../../domain/allowance.js'
import { spentByCategory } from '../../domain/insights.js'
import {
  datePart,
  during,
  earlier,
  expenses,
  findMatches,
  label,
  lastDay,
  levels,
  ofType,
  outstanding,
  ratio,
  shift,
  sum,
  summary,
} from '../../domain/model.js'
import { joinNames } from './story.js'

// The dates a sheet covers: the ones it was opened with, or the month being shown.
function useRange(modal) {
  const { month, today } = useApp()
  return { from: modal.from || month + '-01', to: modal.to || earlier(today, lastDay(month)) }
}

const Shared = ({ from, to, left }) => (
  <Pair
    name={left === 1 ? 'For ' + label(to) : `Shared over ${label(from)} to ${label(to)}`}
    value={left === 1 ? '1 day' : left + ' days'}
  />
)

// The sum behind "₹X a day", one line for each step.
export function AllowanceDetail() {
  const { db, data, month, today, time, fmt, open, close } = useApp()
  const share = month === datePart(today) ? allowance(db, today, dayIsOver(db, today, time)) : null
  const monthTitle = label(month + '-01', { month: 'long' })
  const list = (title, fixed) => () => open('list', { title, type: 'expense', fixed })
  const minus = (value) => (value > 0 ? '−' + fmt(value) : fmt(0))
  if (data.budget == null)
    return (
      <div className="form">
        <p>There is no limit for {monthTitle}. Set one to see what you can spend each day.</p>
        <button type="button" className="btn primary large" onClick={() => open('budget')}>
          Set a limit
        </button>
      </div>
    )
  const free = share ? share.free : data.left
  const kept = share?.bills.filter((item) => item.amount) || []
  return (
    <div className="form">
      <div>
        <Pair name={`Your ${monthTitle} limit`} value={fmt(data.budget)} onClick={() => open('budget')} />
        {share?.before > 0 && (
          <Pair name={`The days before you started on ${label(db.start)}`} value={minus(share.before)} />
        )}
        <Pair name="Everyday spending" value={minus(data.everyday)} onClick={list('Everyday spending', false)} />
        <Pair name="Paid bills" value={minus(data.fixed)} onClick={list('Paid bills', true)} />
        {share?.kept > 0 && (
          <Pair name={kept.length === 1 ? 'Kept for ' + kept[0].b.name : 'Kept for bills'} value={minus(share.kept)} />
        )}
        <Pair
          total
          name={free < 0 ? 'Over your limit' : share ? 'Free to spend' : 'Left at the end'}
          value={fmt(Math.abs(free))}
        />
        {share && <Shared from={share.from} to={share.last} left={share.left} />}
      </div>
      {share?.isShort && (
        <div>
          <p>You have less than that, so your money decides:</p>
          <Pair name="Cash you have" value={fmt(share.money.cash)} onClick={() => open('cash')} />
          {share.money.bills > 0 && <Pair name="Bills until then" value={minus(share.money.bills)} />}
          {share.money.loans > 0 && <Pair name="Loans to pay back" value={minus(share.money.loans)} />}
          {share.money.goals > 0 && <Pair name="Put aside for goals" value={minus(share.money.goals)} />}
          <Pair
            total
            name={share.money.late ? 'Yours until your salary comes' : share.payday ? 'Yours until payday' : 'Yours'}
            value={fmt(share.money.free)}
          />
          <Shared from={share.from} to={share.money.until} left={share.money.left} />
        </div>
      )}
      {share && (
        <div className="each-day">
          Each day
          <strong>{fmt(share.daily)}</strong>
        </div>
      )}
      {share?.pending > 0 && <p>Some bills have no price yet, so they are not taken off here.</p>}
      {data.fixedUnpaid > 0 && <p>{fmt(data.fixedUnpaid)} set aside for bills is not recorded yet.</p>}
      {data.fixedOver > 0 && <p>Bills cost {fmt(data.fixedOver)} more than you set aside.</p>}
      <div className="buttons">
        <button type="button" className="btn primary" onClick={() => close()}>
          Got it
        </button>
        <button type="button" className="btn" onClick={() => open('budget')}>
          Change my limit
        </button>
      </div>
    </div>
  )
}

export function CashDetail({ modal }) {
  const { db, fmt, open } = useApp()
  const { from, to } = useRange(modal)
  const data = summary(db, from, to)
  const steps = [
    ['Salary', data.salary, 'salary'],
    ['Other income', data.income, 'income'],
    ['Borrowed', data.borrow, 'borrow'],
    ['Spent', -data.expense, 'expense'],
    ['Invested', -data.invest, 'invest'],
    ['Paid back', -data.repay, 'repay'],
  ]
  return (
    <div className="form">
      <p>{`From ${label(from)} to ${label(to)}. Borrowed money is in your cash, and still owed.`}</p>
      <div>
        <Pair name="You started with" value={fmt(data.opening)} />
        {steps.map(([title, value, type]) => (
          <Pair
            key={type}
            name={title}
            value={fmt(value, true)}
            onClick={value ? () => open('list', { title, type, from, to }) : undefined}
          />
        ))}
        <Pair total name={data.cash < 0 ? 'Short by' : 'Still yours'} value={fmt(Math.abs(data.cash))} />
        <Pair name="You still owe" value={fmt(data.debt)} onClick={data.debt ? () => open('debt') : undefined} />
      </div>
      <button type="button" className="btn" onClick={() => open('opening')}>
        Change starting cash
      </button>
    </div>
  )
}

export function DebtDetail() {
  const { db, month, today, data, fmt, open } = useApp()
  const cutoff = earlier(today, lastDay(month))
  const then = { ...db, rows: db.rows.filter((row) => row.date <= cutoff) }
  return (
    <div className="form">
      <p>What you borrowed, less what you paid back by {label(cutoff)}.</p>
      <div>
        {ofType(then.rows, 'borrow').map((loan) => (
          <Pair
            key={loan.id}
            name={loan.note}
            value={outstanding(then, loan) ? fmt(outstanding(then, loan)) : 'Paid back'}
            onClick={() => open('loan', { id: loan.id })}
          />
        ))}
        <Pair total name="You still owe" value={fmt(data.debt)} />
      </div>
      <button type="button" className="btn" onClick={() => open('entry', { type: 'borrow' })}>
        <Icon name="plus" />
        Record a loan
      </button>
    </div>
  )
}

export function DayList({ modal }) {
  const { db, fmt, open } = useApp()
  const { from, to } = useRange(modal)
  const names = (rows) => joinNames(spentByCategory(db, rows).map((cat) => cat.name))
  const days = []
  for (let day = to; day >= from; day = shift(day, -1)) days.push(day)
  if (!days.length) return <Empty>Nothing here yet.</Empty>
  return days.map((day) => {
    const rows = expenses(during(db.rows, day, day))
    const unchecked = !db.reviewed[day] && day >= db.start
    return (
      <button type="button" className="row" key={day} onClick={() => open('review', { date: day })}>
        <DayStamp day={day} warn={unchecked} />
        <span className="row-text">
          <strong>{rows.length === 1 ? '1 expense' : (rows.length || 'No') + ' expenses'}</strong>
          <small>
            {[unchecked && 'To check', from.slice(0, 7) !== to.slice(0, 7) && label(day), names(rows)]
              .filter(Boolean)
              .join(', ')}
          </small>
        </span>
        <span className="row-amount">{fmt(sum(rows))}</span>
      </button>
    )
  })
}

export function PriorityDetail({ modal }) {
  const { db, fmt, open, prefs } = useApp()
  const range = useRange(modal)
  const rows = expenses(during(db.rows, range.from, range.to)).filter((row) => row.level === modal.level)
  const total = sum(rows)
  return (
    <div className="form">
      <strong className="figure">{fmt(total)}</strong>
      <div>
        {spentByCategory(db, rows).map((cat) => (
          <button
            type="button"
            className="row"
            key={cat.id}
            onClick={() => open('breakdown', { ...range, cat: cat.id, level: modal.level })}
          >
            <CategoryTile cat={cat} />
            <span className="row-text">
              <strong>{cat.name}</strong>
              {!prefs.hidden && <small>{ratio(cat.amount, total)}% of this</small>}
            </span>
            <span className="row-amount">{fmt(cat.amount)}</span>
          </button>
        ))}
        {!rows.length && <Empty icon="pie">Nothing here.</Empty>}
      </div>
    </div>
  )
}

export function EntryList({ modal }) {
  const { db, fmt, open, prefs } = useApp()
  const range = useRange(modal)
  const all = during(db.rows, range.from, range.to)
  const { type, cat, level, fixed, addType } = modal
  const rows = findMatches(
    fixed == null ? all : all.filter((row) => !!row.fixed === fixed),
    db,
    { type, cat, level },
    prefs.hidden
  )
  const category = db.cats.find((item) => item.id === cat)
  const own = category ? expenses(all).filter((row) => row.cat === cat) : []
  const hasLevel = category && level != null && level !== ''
  return (
    <div className="form">
      <div className="between">
        <strong className="figure">{fmt(sum(rows))}</strong>
        <span className="sub">{entryCount(rows.length)}</span>
      </div>
      {category && !hasLevel && rows.length > 0 && (
        <SplitBar
          hidden={prefs.hidden}
          thin
          parts={levels.map((name, i) => ({
            key: name,
            value: sum(own.filter((row) => row.level === i)),
            color: levelColors[i],
          }))}
        />
      )}
      {hasLevel && !prefs.hidden && (
        <p>
          {`That is ${ratio(sum(rows), sum(own))}% of the ${fmt(sum(own))} you spent on ${category.name}, and ${ratio(
            sum(rows),
            sum(expenses(all).filter((row) => row.level === level))
          )}% of all ${levels[level].toLowerCase()} spending.`}
        </p>
      )}
      <div>
        <Entries rows={rows} dated empty="Nothing here yet." />
      </div>
      {hasLevel && (
        <button type="button" className="btn" onClick={() => open('breakdown', { ...range, cat, level: '' })}>
          Everything in {category.name}
        </button>
      )}
      {addType && (
        <button type="button" className="btn primary large" onClick={() => open('entry', { type: addType })}>
          <Icon name="plus" />
          Add
        </button>
      )}
    </div>
  )
}
