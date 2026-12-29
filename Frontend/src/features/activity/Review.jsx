import { useApp } from '../../app/context.js'
import { CloseButton, Dialog } from '../../components/Dialog.jsx'
import { FormError } from '../../components/fields.jsx'
import { glyphs } from '../../components/glyphs.js'
import { Icon } from '../../components/icons.jsx'
import { categoryLook } from '../../domain/categories.js'
import { reviewCommand } from '../../domain/commands.js'
import { during, expenses, inbound, label, names, sum, twelve } from '../../domain/model.js'

const minutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
const dawn = 6 * 60
const gapWorthAsking = 3 * 60

// The day as an arc from 6 am to midnight. Bigger circles cost more.
function DayArc({ rows, hidden }) {
  const { db } = useApp()
  const top = Math.max(1, ...rows.map((row) => row.amount))
  return (
    <svg className="day-arc" viewBox="0 0 350 206" aria-hidden="true">
      <path d="M17 176A158 146 0 0 1 333 176" />
      {rows.map((row) => {
        const part = Math.max(0, Math.min(1, (minutes(row.time) - dawn) / (24 * 60 - dawn)))
        const angle = Math.PI * (1 - part)
        const x = 175 + 158 * Math.cos(angle)
        const y = 176 - 146 * Math.sin(angle)
        const radius = hidden ? 20 : 17 + 11 * Math.sqrt(row.amount / top)
        const { icon } = categoryLook(db.cats.find((cat) => cat.id === row.cat))
        return (
          <g key={row.id}>
            <circle cx={x} cy={y} r={radius} style={{ '--part': Math.round(part * 100) + '%' }} />
            <path
              className="arc-icon"
              transform={`translate(${x - 10} ${y - 10}) scale(.8333)`}
              d={glyphs[icon] || glyphs.tag}
            />
          </g>
        )
      })}
      <text x="0" y="203">
        6 am
      </text>
      <text x="350" y="203" textAnchor="end">
        12 am
      </text>
    </svg>
  )
}

// Points at the longest quiet stretch of the day, where something is most likely missing.
function question(rows, day, today) {
  if (!rows.length) return day === today ? 'Nothing is recorded yet.' : 'Nothing is recorded for this day.'
  const times = rows.map((row) => row.time).sort()
  let longest = [0]
  for (let i = 1; i < times.length; i++) {
    const gap = minutes(times[i]) - minutes(times[i - 1])
    if (gap > longest[0]) longest = [gap, times[i - 1], times[i]]
  }
  return longest[0] >= gapWorthAsking
    ? `Nothing is recorded between ${twelve(longest[1])} and ${twelve(longest[2])}.`
    : 'Check the list, then you are done.'
}

export function Review({ modal, back }) {
  const { assist, db, today, open, close, save, fmt, error, snooze, prefs } = useApp()
  const day = modal.date || today
  const rows = during(db.rows, day, day).sort((a, b) => a.time.localeCompare(b.time))
  const spending = expenses(rows)
  // The preview from the reminder settings always shows the question.
  const checked = db.reviewed[day] && !modal.preview
  const title = modal.preview
    ? 'Preview'
    : day === today
      ? 'Tonight'
      : label(day, { weekday: 'short', day: 'numeric', month: 'short' })

  function confirm() {
    if (modal.preview) return close()
    const next = { ...db, reviewed: { ...db.reviewed, [day]: true } }
    if (save(next, spending.length ? 'Day checked.' : 'Nothing spent that day.', reviewCommand(day))) close()
  }

  return (
    <Dialog
      className="review"
      title={title + ', check the day'}
      header={
        <header className="sheet-head">
          <strong className="heading">{title}</strong>
          <CloseButton back={back} />
        </header>
      }
    >
      <div className="review-arc">
        <DayArc rows={spending} hidden={prefs.hidden} />
        <div>
          <strong>{fmt(sum(spending))}</strong>
          <span>{spending.length === 1 ? '1 expense' : (spending.length || 'No') + ' expenses'}</span>
        </div>
      </div>
      <h3 className="headline">
        {checked ? 'This day is done' : spending.length ? 'Is anything missing?' : 'Did you spend anything?'}
      </h3>
      <p className="lede">{checked ? 'You can still add or change something.' : question(spending, day, today)}</p>
      <div className="review-list">
        {rows.map((row) => (
          <button type="button" className="row" key={row.id} onClick={() => open('entry', { id: row.id })}>
            <span className="sub">{twelve(row.time)}</span>
            <span className="row-text">
              <strong>{row.note || db.cats.find((cat) => cat.id === row.cat)?.name || names[row.type]}</strong>
              {row.type !== 'expense' && <small>{names[row.type]}</small>}
            </span>
            <span className="row-amount">{fmt(row.amount, inbound(row))}</span>
          </button>
        ))}
      </div>
      {!checked && !modal.preview && assist.day(day)}
      <div className="review-actions">
        <FormError>{error}</FormError>
        {!checked && (
          <button type="button" className="btn large review-done" onClick={confirm}>
            <Icon name="check" size={21} weight={2.2} />
            {spending.length ? 'That’s everything' : 'Nothing spent'}
          </button>
        )}
        <button type="button" className="btn large" onClick={() => open('entry', { date: day })}>
          <Icon name="plus" />
          Add something
        </button>
        {!checked && !modal.preview && day === today && (
          <button type="button" className="text-button plain" onClick={() => snooze(day)}>
            Ask me again in 15 minutes
          </button>
        )}
      </div>
    </Dialog>
  )
}
