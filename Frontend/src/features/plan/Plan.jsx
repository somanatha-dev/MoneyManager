import { useApp } from '../../app/context.js'
import { Empty, Pair } from '../../components/controls.jsx'
import { Icon } from '../../components/icons.jsx'
import {
  changeEntry,
  clock,
  earlier,
  effective,
  label,
  lastDay,
  ofType,
  outstanding,
  twelve,
  uid,
} from '../../domain/model.js'
import { BillStrip } from '../bills/BillStrip.jsx'

function PlanAction({ icon, title, subtitle, action }) {
  return (
    <button className="plan-action" type="button" onClick={action}>
      <span className="section-icon">
        <Icon name={icon} />
      </span>
      <span>
        <strong>{title}</strong>
        <small>{subtitle}</small>
      </span>
      <Icon name="right" size={17} />
    </button>
  )
}

export function Plan() {
  const { assist, db, data, month, today, demo, rate, payDate, salaryDue, prefs, fmt, open, save } = useApp()
  const cutoff = earlier(today, lastDay(month))
  const salary = ofType(data.rows, 'salary')[0]
  const plan = effective(db.plans, month)
  const loans = ofType(db.rows, 'borrow').filter((loan) => loan.date <= cutoff)
  const activeCategories = db.cats.filter((cat) => !cat.archived)
  function confirmSalary() {
    if (prefs.hidden) {
      open('entry', { type: 'salary', date: cutoff })
      return
    }
    const row = {
      id: uid(),
      type: 'salary',
      amount: rate.salary,
      note: 'Monthly salary',
      date: cutoff,
      time: demo ? '21:30' : clock().slice(11, 16),
    }
    try {
      save(changeEntry(db, row), 'Salary received · ' + fmt(row.amount))
    } catch {
      open('entry', { type: 'salary', date: cutoff })
    }
  }
  return (
    <div className="plan-grid">
      <div className="plan-column">
        <section className="panel salary-panel paper">
          <div className="between">
            <div className="day-title">
              <span className="section-icon">
                <Icon name="bank" />
              </span>
              <h2>Monthly salary</h2>
            </div>
            <IconButtonForSalary open={open} />
          </div>
          {salary && (
            <button className="salary-status" onClick={() => open('entry', { id: salary.id })}>
              <Icon name="check" size={14} /> Received
            </button>
          )}
          <strong className="salary-amount money">
            {rate.salary ? fmt(rate.salary) : 'Set your salary'}
          </strong>
          <p>
            {salary
              ? 'Received ' + fmt(salary.amount) + ' on ' + label(salary.date)
              : db.included === month
                ? 'Included in opening cash'
                : salaryDue
                  ? 'Awaiting receipt · due ' + label(payDate)
                  : rate.salary
                    ? 'Expected on ' + label(payDate)
                    : 'Set your recurring pay and usual payday.'}
          </p>
          <div className="buttons">
            {salary ? (
              <button
                className="btn secondary"
                type="button"
                onClick={() => open('entry', { id: salary.id })}
              >
                View salary entry
                <Icon name="arrow" size={16} />
              </button>
            ) : salaryDue ? (
              <>
                <button className="btn primary" type="button" onClick={confirmSalary}>
                  Confirm receipt
                  <Icon name="check" size={16} />
                </button>
                <button
                  className="text-button"
                  type="button"
                  onClick={() => open('entry', { type: 'salary', date: cutoff })}
                >
                  Change amount or date
                </button>
              </>
            ) : (
              <button className="btn secondary" type="button" onClick={() => open('salary')}>
                {rate.salary ? 'Edit salary schedule' : 'Set salary'}
                <Icon name="arrow" size={16} />
              </button>
            )}
          </div>
          <div className="plan-limit">
            <span>
              <small>Spending limit</small>
              <strong>{data.budget == null ? 'Unset' : fmt(data.budget)}</strong>
            </span>
            <button className="btn primary" onClick={() => open('budget')}>
              {data.budget == null ? 'Set budget' : 'Edit budget'}
            </button>
          </div>
        </section>
        <section className="panel plan-panel">
          <h2>Monthly bills</h2>
          <PlanAction
            icon="home"
            title="Bill reserve"
            subtitle={fmt(data.fixed) + ' paid · ' + fmt(plan.fixed || 0) + ' reserved'}
            action={() => open('budget')}
          />
        </section>
        {assist?.plan}
        <section className="panel plan-bills">
          <BillStrip />
          <p className="caption">
            Schedules track due dates. The reserve is the part of your budget set aside for bills.
          </p>
        </section>
        <section className="panel plan-panel movements">
          <h2>Cash & transfers</h2>
          <PlanAction
            icon="wallet"
            title="Opening cash"
            subtitle={fmt(db.opening) + ' at the start of tracking'}
            action={() => open('opening')}
          />
          <PlanAction
            icon="chart"
            title="Investment transfers"
            subtitle={fmt(data.invest) + ' transferred this month'}
            action={() =>
              open('list', { title: 'Investment transfers', type: 'invest', addType: 'invest' })
            }
          />
          <PlanAction
            icon="in"
            title="Other income"
            subtitle={fmt(data.income) + ' received this month'}
            action={() => open('list', { title: 'Other income', type: 'income', addType: 'income' })}
          />
        </section>
      </div>
      <div className="plan-column">
        <section className="panel plan-panel loan-panel">
          <div className="between">
            <h2>Borrowing</h2>
            <button
              className="text-button"
              type="button"
              onClick={() => open('entry', { type: 'borrow' })}
            >
              <Icon name="plus" size={16} />
              Record loan
            </button>
          </div>
          <strong className="salary-amount money">{fmt(data.debt)}</strong>
          <p>Outstanding as of {label(cutoff)}</p>
          {loans.map((loan) => {
            const balance = outstanding(
              { ...db, rows: db.rows.filter((row) => row.date <= cutoff) },
              loan
            )
            return (
              <Pair
                key={loan.id}
                name={loan.note + (loan.due && balance ? ' · Due ' + label(loan.due) : '')}
                value={balance ? fmt(balance) : 'Paid back'}
                onClick={() => open('loan', { id: loan.id })}
              />
            )
          })}
          {!loans.length && <Empty>No borrowing recorded.</Empty>}
        </section>
        <section className="panel plan-panel">
          <h2>Preferences</h2>
          <PlanAction
            icon="layers"
            title="Categories"
            subtitle={activeCategories.length + ' active · Edit, pin or archive'}
            action={() => open('categories')}
          />
          <PlanAction
            icon="bell"
            title="Nightly review"
            subtitle={db.enabled ? twelve(db.reminder) + ' IST · In app' : 'Reminders off'}
            action={() => open('reminder')}
          />
          <PlanAction
            icon="calendar"
            title="Review a day"
            subtitle="Check entries or confirm no spending"
            action={() => open('review', { date: cutoff })}
          />
        </section>
      </div>
    </div>
  )
}

function IconButtonForSalary({ open }) {
  return (
    <button
      className="icon-button"
      type="button"
      aria-label="Edit salary schedule"
      onClick={() => open('salary')}
    >
      <Icon name="edit" />
    </button>
  )
}
