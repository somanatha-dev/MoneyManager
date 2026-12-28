import { useApp } from '../../app/context.js'
import { Icon } from '../../components/icons.jsx'
import { ratio } from '../../domain/model.js'

function Engraving() {
  return (
    <svg aria-hidden="true" className="etch" viewBox="0 0 100 140" preserveAspectRatio="none">
      {Array.from({ length: 36 }, (_, i) => (
        <path key={i} d={`M${88 + i * 2} -6 C ${51 + i * 2} 37 ${20 + i * 2} 81 ${5 + i * 3} 150`} />
      ))}
    </svg>
  )
}

export function MonthlyStatement() {
  const { data, fmt, prefs, open, db, demo, rate, today } = useApp()
  const { budget, left, cash, debt, expense } = data
  const used = budget ? ratio(expense, budget) : null
  const fill = budget ? Math.min(1, expense / budget) : expense ? 1 : 0
  const blank = !demo && !db.rows.some((r) => r.type === 'expense')
  if (budget == null)
    return (
      <section className="unplanned">
        <div className="paper cash-first">
          <button onClick={() => open('cash')}>
            Cash balance <Icon name="out" />
            <strong>{fmt(cash)}</strong>
          </button>
          <p>Set a spending limit to see your budget here.</p>
          <button className="btn primary" onClick={() => open('budget')}>
            Set budget
          </button>
          {(!blank || expense > 0) && (
            <button
              className="pair"
              onClick={() => open('list', { type: 'expense', title: 'Expenses' })}
            >
              Spent this month <strong>{fmt(expense)}</strong>
            </button>
          )}
          {(!blank || debt > 0) && (
            <button className="pair" onClick={() => open('debt')}>
              Still owed <strong>{fmt(debt)}</strong>
            </button>
          )}
        </div>
        {blank && (
          <div className="start-list">
            <h2>Start your ledger</h2>
            <p>Record a purchase or set up your monthly plan.</p>
            <button className="btn primary" onClick={() => open('entry', { date: today })}>
              <Icon name="plus" />
              Add first expense
            </button>
            {!db.opening && (
              <button className="choice" onClick={() => open('opening')}>
                <Icon name="wallet" />
                <span>
                  Set opening cash<small>Money you have today</small>
                </span>
                <Icon name="right" />
              </button>
            )}
            {!rate.salary && (
              <button className="choice" onClick={() => open('salary')}>
                <Icon name="calendar" />
                <span>
                  Set salary<small>Take-home pay and payday</small>
                </span>
                <Icon name="right" />
              </button>
            )}
          </div>
        )}
      </section>
    )
  const long = fmt(Math.abs(left)).length > 8
  return (
    <section aria-label="Monthly balances" className={'folio' + (long ? ' wide-number' : '')}>
      <div className="cover">
        <button className="budget-face" onClick={() => open('budgetDetail')}>
          {!long && <Engraving />}
          <span>
            {left < 0 ? 'Over budget' : 'Budget left'}
            <Icon name="out" size={22} />
          </span>
          <strong className="figure" key={fmt(left)}>
            {fmt(Math.abs(left))}
          </strong>
        </button>
      </div>
      <div className="paper budget-paper">
        <button className="usage-line" onClick={() => open('budgetDetail')}>
          <span>
            {fmt(expense)} spent of {fmt(budget)}
          </span>
          <strong>{prefs.hidden ? '••• used' : used === null ? 'Zero limit' : used + '% used'}</strong>
          {!prefs.hidden && (
            <span className="ticks" aria-hidden="true">
              <span style={{ clipPath: 'inset(0 ' + (1 - fill) * 100 + '% 0 0)' }} />
            </span>
          )}
        </button>
        <div
          className={
            'cash-lines' + ([cash, debt].some((n) => fmt(n).length > 9) ? ' long-balances' : '')
          }
        >
          {[
            [cash, 'Cash balance', 'cash'],
            [debt, 'Still owed', 'debt'],
          ].map(([value, title, kind]) => (
            <button key={kind} onClick={() => open(kind)}>
              <span>{title}</span>
              <strong className="figure" key={fmt(value)}>
                {fmt(value)}
              </strong>
              <Icon name="right" size={16} />
            </button>
          ))}
        </div>
        {cash < left && (
          <button className="gap-note" onClick={() => open('cash')}>
            <Icon name="info" />
            Cash is {fmt(left - cash)} below budget left. Check money in and out.
          </button>
        )}
      </div>
    </section>
  )
}
