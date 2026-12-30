import { useApp } from '../../app/context.js'
import { Standout, Strip } from '../../components/cards.jsx'
import { Ruler } from '../../components/charts/parts.jsx'
import { CategoryTile, Entries } from '../../components/entries.jsx'
import { Icon } from '../../components/icons.jsx'
import { categoryLook, rankCategories } from '../../domain/categories.js'
import { advance, datePart, dayOf, label, ratio, sum } from '../../domain/model.js'

const Card = ({ children, strip }) => (
  <Standout ground="paper" className="home-money" strip={strip}>
    {children}
  </Standout>
)

// The four categories with the most entries. One tap opens Add with the category already chosen.
function CategoryStrip() {
  const { db, add } = useApp()
  return (
    <Strip tall label="Add to a category">
      {rankCategories(db)
        .slice(0, 4)
        .map((cat) => {
          const { icon, tint } = categoryLook(cat)
          return (
            <button
              type="button"
              key={cat.id}
              aria-label={'Add ' + cat.name + ' spending'}
              onClick={() => add({ cat: cat.id })}
            >
              <span className={'quick-tile tint-' + tint}>
                <Icon name={icon} size={19} weight={2} />
                <i>
                  <Icon name="plus" size={11} weight={3.4} />
                </i>
              </span>
              <span className="strip-name">{cat.name}</span>
            </button>
          )
        })}
    </Strip>
  )
}

function keptLabel(bills) {
  const [only] = bills
  return bills.length === 1 && only.b.name.length <= 10 ? 'Kept for ' + only.b.name : 'Kept for bills'
}

export function MoneyCard({ share, current }) {
  const { data, fmt, prefs, open } = useApp()
  const limit = data.budget
  const figures = share
    ? [
        ['Spent', data.expense, '--f-spent'],
        [keptLabel(share.bills), share.kept, '--f-inv'],
        ['Free', share.isShort ? share.money.free : Math.max(0, share.free), '--f-left'],
      ]
    : limit != null
      ? [
          ['Spent', data.expense, '--f-spent'],
          [data.left < 0 ? 'Over' : 'Left', Math.abs(data.left), data.left < 0 ? '--danger' : '--f-left'],
        ]
      : [
          ['Bills', data.fixed, '--f-inv'],
          ['Everyday', data.everyday, '--f-spent'],
        ]
  return (
    <Card strip={<CategoryStrip />}>
      <div className="figures">
        {figures.map(([name, value, color]) => (
          <div key={name}>
            <span>
              <i className="swatch" style={{ background: `var(${color})` }} />
              {name}
            </span>
            <strong>{fmt(value)}</strong>
          </div>
        ))}
      </div>
      <Ruler
        hidden={prefs.hidden}
        parts={figures.map(([key, value, color]) => ({ key, value, color: `var(${color})` }))}
      />
      <div className="between">
        <span className="sub">
          {prefs.hidden
            ? 'Amounts are hidden'
            : share?.isShort
              ? 'Your money decides, not your limit'
              : limit != null
                ? `${Math.round(ratio(data.expense, limit))}% of ${fmt(limit)} used`
                : 'No spending limit yet'}
        </span>
        <button type="button" className="text-button" onClick={() => open(limit == null ? 'budget' : 'budgetDetail')}>
          {limit == null ? 'Set a limit' : current ? 'How it works' : 'Details'}
          <Icon name="right" size={17} />
        </button>
      </div>
    </Card>
  )
}

// Spending has passed the limit: say what happened and offer two ways on.
export function OverLimit({ share, accept }) {
  const { db, data, today, fmt, open, prefs } = useApp()
  const spentToday = sum(db.rows.filter((row) => row.type === 'expense' && row.date === today))
  const suddenly = share.free + spentToday >= 0
  const step = 50000
  const raised = Math.ceil((share.budget - share.free + 1) / step) * step
  const nextMonth = dayOf(advance(datePart(today), 1), 1)
  return (
    <Card
      strip={
        <Strip label="What next">
          <button type="button" onClick={accept}>
            Leave it
            <small>start fresh on {label(nextMonth)}</small>
          </button>
          <button type="button" onClick={() => open('budget', { limit: raised })}>
            Raise limit
            <small>to {fmt(raised)}</small>
          </button>
        </Strip>
      }
    >
      <h2 className="heading">{suddenly ? 'One big day did it' : 'You’re past your limit'}</h2>
      <p className="sub">
        {suddenly ? 'You were on track until today. ' : ''}
        You have {fmt(data.cash)} in cash.
      </p>
      <Ruler
        hidden={prefs.hidden}
        parts={[
          { key: 'limit', value: share.budget, color: 'var(--f-spent)' },
          { key: 'over', value: -share.free, color: 'var(--danger)' },
        ]}
      />
      <div className="between">
        <span className="sub">Limit {fmt(share.budget)}</span>
        <strong className="over-text">{fmt(-share.free)} over</strong>
      </div>
    </Card>
  )
}

// While the dial is being dragged this card shows the day under the finger.
export function DayPeek({ day, rows, index, pick }) {
  const { today, open, add, month } = useApp()
  const last = day >= today || datePart(day) !== month
  const step = (by) => pick(day === today && by > 0 ? null : index + by)
  return (
    <Card
      strip={
        <Strip label={label(day)}>
          <button type="button" disabled={index === 0} onClick={() => step(-1)}>
            Day before
          </button>
          <button type="button" onClick={() => open('review', { date: day })}>
            Open day
          </button>
          <button type="button" onClick={() => add({ date: day })}>
            Add here
          </button>
          <button type="button" onClick={() => (last ? pick(null) : step(1))}>
            {last ? 'Done' : 'Day after'}
          </button>
        </Strip>
      }
    >
      {rows.length ? (
        <>
          <Entries rows={rows.slice(0, 2)} />
          {rows.length > 2 && <p className="sub">and {rows.length - 2} more</p>}
        </>
      ) : (
        <div className="row">
          <CategoryTile />
          <span className="row-text">
            <strong>Nothing spent</strong>
            <small>{label(day, { weekday: 'long', day: 'numeric', month: 'long' })}</small>
          </span>
        </div>
      )}
    </Card>
  )
}

const steps = [
  ['wallet', 'Cash you have now', 'What you can spend today', 'opening'],
  ['in', 'Monthly salary', 'And the day it arrives', 'salary'],
  ['target', 'Spending limit', 'What you want to stay under', 'budget'],
]
export function FirstSteps() {
  const { open, add } = useApp()
  return (
    <Card
      strip={
        <Strip label="Other ways to start">
          <button type="button" onClick={() => add()}>
            Add an expense
          </button>
          <button type="button" onClick={() => open('backup')}>
            Restore a backup
          </button>
        </Strip>
      }
    >
      <h2 className="heading">Three numbers and you’re set</h2>
      {steps.map(([icon, title, text, kind], index) => (
        <button type="button" className="row" key={kind} onClick={() => open(kind)}>
          <span className={'tile' + (index ? '' : ' accent')}>
            <Icon name={icon} />
          </span>
          <span className="row-text">
            <strong>{title}</strong>
            <small>{text}</small>
          </span>
          <Icon name="right" />
        </button>
      ))}
    </Card>
  )
}
