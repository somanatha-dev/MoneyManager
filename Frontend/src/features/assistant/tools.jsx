import { useState } from 'react'
import { useApp } from '../../app/context.js'
import { CardHead } from '../../components/cards.jsx'
import { IconButton } from '../../components/controls.jsx'
import { CategoryTile } from '../../components/entries.jsx'
import { Icon } from '../../components/icons.jsx'
import { budgetPlan } from '../../domain/forecast.js'
import { datePart, label, money } from '../../domain/model.js'
import { observe } from '../../domain/observe.js'
import { suggestCategory } from '../../domain/suggest.js'
import { Say } from './Say.jsx'
import { useSmallQuestion } from './useSmallQuestion.js'
import { Goals } from './Goals.jsx'
import { whyNot } from './words.js'

// What the assistant adds to other screens. Everything here is worked out on the device, except for the
// category that someone asks AI for.

export function DescribeButton({ view, children }) {
  const { assist } = useApp()
  return (
    <button type="button" className="text-button describe" onClick={() => assist.panel(view)}>
      <Icon name="spark" size={18} />
      {children}
    </button>
  )
}

/**
 * A category for words that were typed as "What was it for?". It is only offered. `found` are the categories that
 * the field offers already.
 */
export function Guess({ text: typed, found, choose }) {
  const { db, assist } = useApp()
  const text = typed.trim()
  const local = suggestCategory(text, db)
  const { look, cat, waiting, problem, automatic } = useSmallQuestion({
    ...{ text, wanted: !local && !found.length },
    ask: assist.chats.category,
  })
  const category = db.cats.find(({ id, archived }) => id === (local?.cat || cat) && !archived)
  if (category)
    return found.some(({ id }) => id === category.id) ? null : (
      <button type="button" className="row" onClick={() => choose(category)}>
        <CategoryTile cat={category} />
        <span className="row-text">
          <strong>{category.name}</strong>
          <small>{local ? local.source : 'Suggested by AI'}</small>
        </span>
        <span className="btn small primary">Use it</span>
      </button>
    )
  // Nobody asked, so only a match is worth a word.
  if (automatic && (waiting || cat === null)) return null
  const told = local
    ? local.source
    : waiting
      ? 'Looking for a category…'
      : problem || cat === null
        ? !problem || problem === 'invalid'
          ? 'No clear match among your categories.'
          : whyNot(problem)
        : ''
  if (told)
    return (
      <p className="note" role="status">
        {told}
      </p>
    )
  return look ? (
    <button type="button" className="text-button" onClick={look}>
      <Icon name="spark" size={17} />
      Suggest with AI
    </button>
  ) : null
}

/** The most useful thing to point out, or `children` when there is nothing. */
export function Observation({ kind, children = null }) {
  const { db, today, month, prefs, assist } = useApp()
  const { settings, info, panel, chats } = assist
  const [gone, setGone] = useState('')
  if (!kind && (month !== datePart(today) || !prefs.showInsights || !settings.observe)) return children
  if (kind && !settings.repeats) return null
  if (gone && info.dismissed.includes(gone))
    return (
      <button
        type="button"
        className="text-button"
        onClick={() => {
          chats.dismiss(gone, true)
          setGone('')
        }}
      >
        Dismissed. Undo
      </button>
    )
  const found = observe(db, today, { dismissed: info.dismissed, repeats: settings.repeats })
  const item = found.find(({ repeat }) => !kind || repeat)
  if (!item) return children
  const { key, title, text, filter, before, question, repeat } = item
  return (
    <div className="insight ai-observation">
      <Icon name={repeat ? 'repeat' : 'spark'} />
      <span>
        <Say parts={text} />{' '}
        <button
          type="button"
          className="text-button"
          onClick={() =>
            panel(filter ? 'rows' : 'ahead', { title, filter, then: before, question, repeat, about: text })
          }
        >
          {repeat ? 'Review repeat' : 'See why'}
        </button>
      </span>
      <IconButton
        label="Dismiss"
        icon="close"
        onClick={() => {
          chats.dismiss(key)
          setGone(key)
        }}
      />
    </div>
  )
}

export function BillTools() {
  return (
    <div className="ai-tools">
      <DescribeButton view="bills">Describe bills</DescribeButton>
      <Observation kind="repeat" />
    </div>
  )
}

export function PlanTools() {
  const { db, today, assist } = useApp()
  if (!assist.active) return <Goals />
  const next = budgetPlan(db, today)
  const month = label(next.month + '-01', { month: 'long' })
  const choices = [
    {
      ...{ icon: 'calendar', title: 'Next month’s limit' },
      text: next.budget == null ? `Choose one for ${month}` : `${money(next.budget)} from ${month}`,
      open: () => assist.panel('proposal', { proposal: { kind: 'budget', draft: {} } }),
    },
    {
      ...{ icon: 'wallet', title: 'Before payday', text: 'See what a purchase would leave' },
      open: () => assist.panel('purchase'),
    },
  ]
  return (
    <>
      <Goals />
      <section className="card ai-plans">
        <CardHead title="Try a plan" />
        {choices.map(({ icon, title, text, open }) => (
          <button key={title} type="button" className="row" onClick={open}>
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
        <DescribeButton view="setup">Set up from a sentence</DescribeButton>
      </section>
    </>
  )
}
