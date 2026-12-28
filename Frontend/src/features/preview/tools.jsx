import { useEffect, useState } from 'react'
import { useApp } from '../../app/context.js'
import { CardHead } from '../../components/cards.jsx'
import { IconButton } from '../../components/controls.jsx'
import { Icon } from '../../components/icons.jsx'
import { effective, money, summary, uid } from '../../domain/model.js'
import { findInsights } from './insights.js'
import { keyword, month, next, projection, start, suggestion, today } from './sample.js'

export function DescribeButton({ view, children }) {
  const { assist } = useApp()
  return (
    <button type="button" className="text-button" onClick={() => assist.panel(view)}>
      {children}
    </button>
  )
}

// Suggests a category for the note, and offers to remember a correction.
export function Suggestion({ note, cat, select }) {
  const { assist, db } = useApp()
  const { rules, setRules } = assist
  const [result, setResult] = useState(null)
  const term = keyword(note)
  useEffect(() => {
    if (!term) return
    const timer = setTimeout(() => setResult({ note, hint: suggestion(note, db, rules) }), 300)
    return () => clearTimeout(timer)
  }, [note, term, db, rules])
  if (!term || result?.note !== note || !result.hint) return null
  const { source, cat: id } = result.hint
  const category = db.cats.find((item) => item.id === id)
  if (!category || cat === id) return null
  return (
    <div className="insight ai-suggestion" role="status">
      <span>
        {category.name}
        <small>{source}</small>
      </span>
      {cat ? (
        <button type="button" className="text-button" onClick={() => setRules({ ...rules, [term]: cat })}>
          Remember for {term}
        </button>
      ) : (
        <button type="button" className="text-button" onClick={() => select(category)}>
          Use {category.name}
        </button>
      )}
    </div>
  )
}

export function Observation({ bill = false }) {
  const { db, items, month: period, prefs, assist } = useApp()
  const { dismissed, dismiss, panel } = assist
  const [undo, setUndo] = useState('')
  if (!bill && (!prefs.showInsights || !prefs.insights || period !== month)) return null
  const info = findInsights(db, items, prefs.recurring).find(
    ({ id }) => (!bill || id === 'repeat') && !dismissed.includes(id)
  )
  if (undo && dismissed.includes(undo))
    return (
      <button
        type="button"
        className="text-button"
        onClick={() => {
          dismiss(dismissed.filter((id) => id !== undo))
          setUndo('')
        }}
      >
        Suggestion dismissed. Undo
      </button>
    )
  if (!info) return null
  const title = info.id === 'repeat' ? 'Possible repeat' : 'Behind this change'
  return (
    <div className="insight ai-observation">
      <Icon name={bill ? 'repeat' : 'spark'} />
      <span>
        {info.text}{' '}
        <button
          type="button"
          className="text-button"
          onClick={() => panel('rows', { ...info, title, observation: true })}
        >
          {bill ? 'Review repeat' : 'See why'}
        </button>
      </span>
      <IconButton
        label="Dismiss suggestion"
        icon="close"
        onClick={() => {
          dismiss([...dismissed, info.id])
          setUndo(info.id)
        }}
      />
    </div>
  )
}

export function BillTools() {
  return (
    <div className="ai-tools">
      <DescribeButton view="bills">Describe bills</DescribeButton>
      <Observation bill />
    </div>
  )
}

export function ReportTools({ period, rows }) {
  const { assist } = useApp()
  return (
    <div className="ai-links">
      <button
        type="button"
        className="text-button"
        onClick={() => assist.askAbout('Spending', rows, period.from, period.to)}
      >
        Explain this spending
      </button>
      <button type="button" className="text-button" onClick={() => assist.panel('review', { to: period.to })}>
        Monthly review
      </button>
    </div>
  )
}

export function PlanTools() {
  const { assist, db } = useApp()
  const { budget } = effective(db.plans, next)
  const { scenario, setup, goals = [] } = db
  const after = scenario && projection(db, summary(db, start, today).cash, scenario.price, scenario.saving)
  const purchase = scenario && {
    amount: String(scenario.price / 100),
    saving: String(scenario.saving / 100),
  }
  const choices = [
    ['budget', 'calendar', 'Next month’s budget', budget == null ? 'Set a January limit' : money(budget) + ' limit'],
    ['goal', 'target', 'New savings goal', 'Estimate monthly contributions'],
    [
      'purchase',
      'wallet',
      'Before payday',
      after ? `${money(after.left)} left after ${money(scenario.price)}` : 'Check a purchase',
    ],
  ]
  return (
    <section className="card ai-plans">
      <CardHead title="Try a plan" />
      {choices.map(([kind, icon, title, text]) => (
        <button
          key={kind}
          type="button"
          className="row"
          onClick={() =>
            assist.panel('proposal', { id: uid(), proposal: { kind, ...(kind === 'purchase' && purchase) } })
          }
        >
          <span className="tile">
            <Icon name={icon} />
          </span>
          <span className="row-text">
            <strong>{title}</strong>
            <small>{text}</small>
          </span>
          <Icon name="right" size={18} />
        </button>
      ))}
      {goals.map((goal) => (
        <p key={goal.id} className="sub">
          {goal.title}: {money(goal.saved)} of {money(goal.target)}, {money(goal.payment)} monthly,{' '}
          {Math.ceil((goal.target - goal.saved) / goal.payment)} contributions
        </p>
      ))}
      {setup && (
        <p className="sub">
          January:{' '}
          {Object.entries(setup)
            .filter(([, value]) => value != null)
            .map(([name, value]) => name + ' ' + money(value))
            .join(', ')}
        </p>
      )}
      <DescribeButton view="setup">Set up from a sentence</DescribeButton>
    </section>
  )
}
