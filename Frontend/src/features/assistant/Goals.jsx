import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { CardHead } from '../../components/cards.jsx'
import { Pair } from '../../components/controls.jsx'
import { FormError } from '../../components/fields.jsx'
import { Icon } from '../../components/icons.jsx'
import { deleteGoalCommand, editGoalCommand } from '../../domain/commands.js'
import { goalPlan, isReached } from '../../domain/forecast.js'
import { datePart, label, money, parseAmount, toInput } from '../../domain/model.js'
import { GoalForm } from './forms/GoalForm.jsx'
import { Amount } from './figures.jsx'

const longMonth = (month) => label(month + '-01', { month: 'long', year: 'numeric' })

function Progress({ goal }) {
  const { prefs } = useApp()
  // How far a goal is would give hidden amounts away.
  const share = prefs.hidden ? 0 : Math.min(100, Math.round((goal.saved * 100) / goal.target))
  return (
    <span className="goal-bar" aria-hidden="true">
      <i style={{ width: share + '%' }} className={isReached(goal) && !prefs.hidden ? 'full' : ''} />
    </span>
  )
}

/** Savings goals on the Plan page. The money stays part of the cash balance until it is spent. */
export function Goals() {
  const { db, today, fmt, assist } = useApp()
  const { goals = [] } = db
  const month = datePart(today)
  const sorted = [...goals].sort((a, b) => Number(isReached(a)) - Number(isReached(b)))
  return (
    <section className="card goals">
      <CardHead title="Savings goals">
        <button
          type="button"
          className="text-button"
          onClick={() =>
            assist.panel('proposal', {
              proposal: { kind: 'goal', draft: { name: '', target: null, monthly: null, saved: 0 } },
            })
          }
        >
          <Icon name="plus" size={17} />
          New
        </button>
      </CardHead>
      {!goals.length && <p className="sub">Name something you save for, and see how long it takes.</p>}
      {sorted.map((goal) => {
        const plan = goalPlan(goal, today)
        return (
          <button type="button" className="goal" key={goal.id} onClick={() => assist.panel('goal', { id: goal.id })}>
            <span className="between">
              <strong>{goal.name}</strong>
              <span className="row-amount">{fmt(goal.saved)}</span>
            </span>
            <Progress goal={goal} />
            <small>
              {goal.done
                ? 'Done'
                : isReached(goal)
                  ? 'You have the whole amount'
                  : `of ${fmt(goal.target)}, until ${longMonth(plan.finish)}`}
              {!isReached(goal) && goal.last === month && ', this month’s part is in'}
            </small>
          </button>
        )
      })}
    </section>
  )
}

export function GoalSheet({ modal }) {
  const { db, today, fmt, save, close, error } = useApp()
  const goal = db.goals?.find(({ id }) => id === modal.id)
  const [amount, setAmount] = useState(() =>
    goal ? toInput(Math.min(goal.monthly, Math.max(0, goal.target - goal.saved)) || goal.monthly) : ''
  )
  const [view, show] = useState('')
  const [problem, warn] = useState('')
  if (!goal) return <p>This goal is no longer here.</p>
  if (view === 'edit') return <GoalForm goal={goal} proposal={{}} />
  const plan = goalPlan(goal, today)
  function putAside() {
    const add = parseAmount(amount)
    if (!add) return warn('Enter how much you put aside.')
    warn('')
    if (save(null, `${money(add)} put aside for ${goal.name}.`, editGoalCommand(goal.id, { add }))) close()
  }
  const finish = (done) =>
    save(null, done ? `${goal.name} is done.` : `${goal.name} is open again.`, editGoalCommand(goal.id, { done }))
  if (view === 'delete')
    return (
      <div className="form">
        <p>Delete “{goal.name}”? Your entries and your cash stay as they are.</p>
        <FormError>{error}</FormError>
        <div className="buttons">
          <button type="button" className="btn" onClick={() => show('')}>
            Keep it
          </button>
          <button
            type="button"
            className="btn primary"
            onClick={() => save(null, `${goal.name} deleted.`, deleteGoalCommand(goal.id)) && close()}
          >
            Delete goal
          </button>
        </div>
      </div>
    )
  return (
    <div className="form ai-form">
      <div className="goal-now">
        <strong className="figure">{fmt(goal.saved)}</strong>
        <span className="sub">of {fmt(goal.target)}</span>
        <Progress goal={goal} />
      </div>
      <div>
        {!isReached(goal) && (
          <>
            <Pair name="Still to save" value={fmt(plan.rest)} />
            <Pair
              name={`At ${fmt(goal.monthly)} a month`}
              value={plan.count === 1 ? '1 month' : `${plan.count} months`}
            />
            <Pair name="Done in" value={longMonth(plan.finish)} />
          </>
        )}
        {goal.last && <Pair name="Last part" value={longMonth(goal.last)} />}
      </div>
      {!goal.done && (
        <>
          {goal.last === datePart(today) && <p className="sub">You already put something aside this month.</p>}
          <Amount
            label="Put aside"
            value={amount}
            change={(value) => {
              setAmount(value)
              warn('')
            }}
          />
          <FormError>{problem || error}</FormError>
          <button type="button" className="btn primary large" onClick={putAside}>
            Put aside
          </button>
          <p className="sub">This only keeps count. The money stays in your cash balance until you spend it.</p>
        </>
      )}
      <div className="ai-links">
        <button type="button" className="text-button" onClick={() => show('edit')}>
          Edit
        </button>
        <button type="button" className="text-button" onClick={() => finish(!goal.done)}>
          {goal.done ? 'Open again' : 'Mark as done'}
        </button>
        <button type="button" className="text-button" onClick={() => show('delete')}>
          Delete
        </button>
      </div>
    </div>
  )
}
