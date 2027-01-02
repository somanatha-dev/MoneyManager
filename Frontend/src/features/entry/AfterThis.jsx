import { useApp } from '../../app/context.js'
import { Dial, DialCentre } from '../../components/charts/Dial.jsx'
import { allowance, dayIsOver, untilText } from '../../domain/allowance.js'
import { dailyTotals, planPerDay } from '../../domain/insights.js'
import { datePart, days, label, lastDay, summary } from '../../domain/model.js'

// What the month looks like with this entry in it. Null when it would not change today's figures.
function useOutcome(row) {
  const { db, today, time } = useApp()
  const month = datePart(today)
  if (row.type !== 'expense' || datePart(row.date) !== month) return null
  const over = dayIsOver(db, today, time)
  const before = allowance(db, today, over)
  if (!before) return null
  const rows = [...db.rows.filter((item) => item.id !== row.id), ...(row.amount ? [row] : [])]
  const next = { ...db, rows }
  const data = summary(next, month + '-01', today)
  return { before, after: allowance(next, today, over), totals: dailyTotals(rows, month, today), data, month }
}

function words({ after }, fmt) {
  if (after.free < 0) return { figure: fmt(-after.free), below: 'over your limit' }
  return { figure: fmt(after.daily), below: untilText(after) }
}

// Phones: the last seven days beside the days that are left.
export function AfterStrip({ row }) {
  const { fmt, prefs, today } = useApp()
  const outcome = useOutcome(row)
  if (!outcome) return null
  const { after, totals } = outcome
  const recent = totals.slice(-7)
  const ahead = Array(Math.min(4, Number(lastDay(datePart(today)).slice(-2)) - totals.length)).fill(after.daily)
  const top = Math.max(1, ...recent, after.daily)
  const height = (value) => (prefs.hidden ? 16 : Math.max(4, (value / top) * 38))
  return (
    <div className="after-strip">
      <span className="after-bars" aria-hidden="true">
        {recent.map((value, i) => (
          <i key={i} className={i === recent.length - 1 ? 'now' : ''} style={{ height: height(value) }} />
        ))}
        {ahead.map((value, i) => (
          <i key={'left' + i} className="left" style={{ height: height(value) }} />
        ))}
      </span>
      <span>
        <b>{after.free < 0 ? fmt(-after.free) + ' over' : fmt(after.daily) + ' a day'}</b>
        {after.free < 0 ? 'your limit after this' : row.amount ? 'left after this' : 'left to spend'}
      </span>
    </div>
  )
}

// Large screens: the whole month, redrawn as the amount is typed.
export function AfterDial({ row }) {
  const { fmt, prefs, today } = useApp()
  const outcome = useOutcome(row)
  if (!outcome)
    return (
      <aside className="hero after-dial">
        <p>This day is not in this month, so what is left of this month stays the same.</p>
      </aside>
    )
  const { before, after, totals, data, month } = outcome
  const less = before.daily - after.daily
  const payday = after.payday || lastDay(month)
  const text = words(outcome, fmt)
  return (
    <aside className="hero after-dial" aria-live="polite">
      <Dial
        {...{ month }}
        name={`${text.figure} ${text.below}`}
        spent={totals}
        count={days(month)}
        plan={planPerDay(data, month)}
        room={after.daily}
        hidden={prefs.hidden}
      >
        <DialCentre above={row.amount ? 'After this' : 'You can spend'} {...text} />
        <div className="dial-foot">
          <b>{after.payday ? 'Payday' : 'Month ends'}</b>
          {label(payday, { weekday: 'short', day: 'numeric', month: 'short' })}
        </div>
      </Dial>
      <p>
        {!row.amount
          ? 'Type an amount to see what it changes.'
          : after.free < 0
            ? 'This goes past your limit for the month.'
            : less > 0
              ? `That is ${fmt(less)} a day less than now. ${row.date === today ? 'Today comes to ' + fmt(totals.at(-1)) + '.' : ''}`
              : 'Your daily amount stays the same.'}
      </p>
    </aside>
  )
}
